import { NextRequest, NextResponse } from "next/server";
import { appGraph } from "@/lib/graph";
import { HumanMessage } from "@langchain/core/messages";

export async function POST(req: NextRequest) {
  try {
    const { thread_id, message, action } = await req.json();

    if (!thread_id) {
      return NextResponse.json({ error: "thread_id is required" }, { status: 400 });
    }

    const config = { configurable: { thread_id } };

    if (action) {
      // Resume from interrupt
      const status = action === "approve" ? "Approved" : "Denied";
      await appGraph.updateState(config, { approvalStatus: status }, "human_approval_node");
      await appGraph.invoke(null, config);
    } else if (message) {
      // New message
      await appGraph.invoke({ messages: [new HumanMessage(message)] }, config);
    } else {
      return NextResponse.json({ error: "message or action is required" }, { status: 400 });
    }

    const state = await appGraph.getState(config);

    if (state.next && state.next.includes("human_approval_node")) {
      return NextResponse.json({
        status: "requires_approval",
        draftResponse: state.values.draftResponse,
        issueType: state.values.issueType
      });
    }

    return NextResponse.json({
      status: "success",
      finalResponse: state.values.finalResponse,
      issueType: state.values.issueType,
      messages: state.values.messages.map((m: any) => ({
        role: m._getType(),
        content: m.content
      }))
    });

  } catch (error: any) {
    console.error("Error in chat API:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
