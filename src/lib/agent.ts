import { Annotation, StateGraph, END, START } from "@langchain/langgraph";
import { BaseMessage, HumanMessage, AIMessage, SystemMessage } from "@langchain/core/messages";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { retrieveContext as getContext } from "./docs";

export const StateAnnotation = Annotation.Root({
  messages: Annotation<BaseMessage[]>({
    reducer: (x, y) => x.concat(y),
    default: () => [],
  }),
  issueType: Annotation<string>({
    reducer: (x, y) => y ?? x,
    default: () => "Unknown",
  }),
  requiresApproval: Annotation<boolean>({
    reducer: (x, y) => y ?? x,
    default: () => false,
  }),
  approvalStatus: Annotation<string>({
    reducer: (x, y) => y ?? x,
    default: () => "None", // None, Pending, Approved, Denied
  }),
  retrievedContext: Annotation<string>({
    reducer: (x, y) => y ?? x,
    default: () => "",
  }),
  draftResponse: Annotation<string>({
    reducer: (x, y) => y ?? x,
    default: () => "",
  }),
  finalResponse: Annotation<string>({
    reducer: (x, y) => y ?? x,
    default: () => "",
  }),
});

function getModel() {
  return new ChatGoogleGenerativeAI({
    model: "gemini-2.5-flash",
    apiKey: process.env.GEMINI_API_KEY || "dummy",
    temperature: 0,
  });
}

async function classifyIntent(state: typeof StateAnnotation.State) {
  const model = getModel();
  const lastMessage = state.messages[state.messages.length - 1].content;
  
  const prompt = `
You are an expert intent classifier. Classify the customer's query into EXACTLY ONE of the following categories:
- "Sales": Product information, subscription plans, pricing details.
- "Technical": Application errors, installation issues, login problems, crashes.
- "Billing": Invoice requests, payment issues, refund requests.
- "Account": Password reset, profile updates, account activation/deactivation.
- "Memory": Asking about previous issues, previous conversations, or past history.

Customer Query: "${lastMessage}"

Output only the category name, nothing else.
`;

  const response = await model.invoke([new HumanMessage(prompt)]);
  const issueType = (response.content as string).trim();
  
  const validTypes = ["Sales", "Technical", "Billing", "Account", "Memory"];
  const finalType = validTypes.includes(issueType) ? issueType : "Sales"; 
  
  // Reset approval states for the new message
  return { issueType: finalType, requiresApproval: false, approvalStatus: "None" };
}

async function retrieveContextNode(state: typeof StateAnnotation.State) {
  const context = getContext(state.issueType);
  return { retrievedContext: context };
}

async function genericAgent(state: typeof StateAnnotation.State, role: string) {
  const model = getModel();
  const lastMessage = state.messages[state.messages.length - 1].content;
  
  const prompt = `
You are a ${role} Support Agent. 
Use the following knowledge base context to draft a response to the customer.
Context:
${state.retrievedContext}

Customer Query: "${lastMessage}"

Draft a helpful and professional response.
`;

  const response = await model.invoke([new HumanMessage(prompt)]);
  return { draftResponse: response.content as string };
}

async function salesAgent(state: typeof StateAnnotation.State) {
  return genericAgent(state, "Sales");
}

async function technicalAgent(state: typeof StateAnnotation.State) {
  return genericAgent(state, "Technical");
}

async function billingAgent(state: typeof StateAnnotation.State) {
  return genericAgent(state, "Billing");
}

async function accountAgent(state: typeof StateAnnotation.State) {
  return genericAgent(state, "Account");
}

async function memoryAgent(state: typeof StateAnnotation.State) {
  const model = getModel();
  const history = state.messages.slice(0, -1).map(m => m._getType() + ": " + m.content).join("\n");
  const lastMessage = state.messages[state.messages.length - 1].content;
  
  const prompt = `
You are a Customer Support Agent. The customer is asking about their previous interactions.
Here is the conversation history:
${history}

Customer Query: "${lastMessage}"

Based ONLY on the conversation history above, answer the customer's query. If there is no relevant history, politely inform them.
`;

  const response = await model.invoke([new HumanMessage(prompt)]);
  return { draftResponse: response.content as string };
}

async function checkApproval(state: typeof StateAnnotation.State) {
  const lastMessage = state.messages[state.messages.length - 1].content.toString().toLowerCase();
  
  const highRiskKeywords = ["refund", "cancel", "closure", "compensation", "escalate"];
  const needsApproval = highRiskKeywords.some(keyword => lastMessage.includes(keyword));
  
  if (needsApproval) {
    return { requiresApproval: true, approvalStatus: "Pending" };
  }
  
  return { requiresApproval: false };
}

async function humanApprovalNode(state: typeof StateAnnotation.State) {
  return {};
}

async function supervisorAgent(state: typeof StateAnnotation.State) {
  const model = getModel();
  
  if (state.requiresApproval && state.approvalStatus === "Approved") {
    return { finalResponse: `[Supervisor Approved]: ${state.draftResponse}` };
  }
  
  if (state.requiresApproval && state.approvalStatus === "Denied") {
    return { finalResponse: `[Supervisor Denied]: We apologize, but your request could not be approved at this time.` };
  }
  
  const prompt = `
You are a Customer Support Supervisor. Review the draft response and improve it if necessary. Make sure it is polite and professional.
Draft: "${state.draftResponse}"

Output ONLY the final response text.
`;

  const response = await model.invoke([new HumanMessage(prompt)]);
  return { finalResponse: response.content as string };
}

export const workflow = new StateGraph(StateAnnotation)
  .addNode("classifyIntent", classifyIntent)
  .addNode("retrieveContext", retrieveContextNode)
  .addNode("salesAgent", salesAgent)
  .addNode("technicalAgent", technicalAgent)
  .addNode("billingAgent", billingAgent)
  .addNode("accountAgent", accountAgent)
  .addNode("memoryAgent", memoryAgent)
  .addNode("checkApproval", checkApproval)
  .addNode("human_approval_node", humanApprovalNode)
  .addNode("supervisor", supervisorAgent)
  
  .addEdge(START, "classifyIntent")
  .addEdge("classifyIntent", "retrieveContext")
  .addConditionalEdges("retrieveContext", (state) => state.issueType, {
    "Sales": "salesAgent",
    "Technical": "technicalAgent",
    "Billing": "billingAgent",
    "Account": "accountAgent",
    "Memory": "memoryAgent",
  })
  .addEdge("salesAgent", "checkApproval")
  .addEdge("technicalAgent", "checkApproval")
  .addEdge("billingAgent", "checkApproval")
  .addEdge("accountAgent", "checkApproval")
  .addEdge("memoryAgent", "supervisor") 
  
  .addConditionalEdges("checkApproval", (state) => {
    if (state.requiresApproval && state.approvalStatus === "Pending") return "Pending";
    return "NotPending";
  }, {
    "Pending": "human_approval_node",
    "NotPending": "supervisor"
  })
  .addEdge("human_approval_node", "supervisor")
  .addEdge("supervisor", END);
