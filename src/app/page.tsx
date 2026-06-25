"use client";

import { useState } from "react";
import { Send, User, Bot, ShieldAlert, Check, X } from "lucide-react";

type Message = {
  id: string;
  role: "user" | "bot" | "system";
  content: string;
  isApproval?: boolean;
  issueType?: string;
};

export default function Home() {
  const [threadId, setThreadId] = useState("demo-user-1");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const sendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage = input;
    setInput("");
    
    setMessages(prev => [...prev, { id: Date.now().toString(), role: "user", content: userMessage }]);
    setIsLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ thread_id: threadId, message: userMessage })
      });
      
      const data = await res.json();
      
      if (data.status === "requires_approval") {
        setMessages(prev => [...prev, {
          id: Date.now().toString(),
          role: "system",
          content: data.draftResponse,
          isApproval: true,
          issueType: data.issueType
        }]);
      } else if (data.status === "success") {
        setMessages(prev => [...prev, {
          id: Date.now().toString(),
          role: "bot",
          content: data.finalResponse,
          issueType: data.issueType
        }]);
      } else {
        setMessages(prev => [...prev, { id: Date.now().toString(), role: "system", content: "Error: " + data.error }]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleApproval = async (action: "approve" | "deny", messageId: string) => {
    setIsLoading(true);
    
    // Remove the approval message from UI
    setMessages(prev => prev.filter(m => m.id !== messageId));

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ thread_id: threadId, action })
      });
      
      const data = await res.json();
      
      if (data.status === "success") {
        setMessages(prev => [...prev, {
          id: Date.now().toString(),
          role: "bot",
          content: data.finalResponse,
          issueType: data.issueType
        }]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-gray-50">
      <header className="bg-white border-b px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-800">ABC Tech Support Agent</h1>
          <p className="text-sm text-gray-500">AI-Powered Support with LangGraph</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-600 font-medium">Thread ID:</label>
          <input
            type="text"
            value={threadId}
            onChange={(e) => setThreadId(e.target.value)}
            className="border rounded px-3 py-1 text-sm outline-none focus:border-blue-500"
          />
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {messages.length === 0 && (
          <div className="text-center text-gray-400 mt-20">
            <Bot className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p>Send a message to start the support session.</p>
            <p className="text-xs mt-2">Try asking about pricing, technical issues, refunds, or your history.</p>
          </div>
        )}
        
        {messages.map((msg) => (
          <div key={msg.id} className={"flex gap-4 max-w-3xl " + (msg.role === "user" ? "ml-auto flex-row-reverse" : "")}>
            <div className={"w-8 h-8 rounded-full flex items-center justify-center shrink-0 " + (
              msg.role === "user" ? "bg-blue-100 text-blue-600" : 
              msg.role === "system" ? "bg-amber-100 text-amber-600" : 
              "bg-gray-200 text-gray-600"
            )}>
              {msg.role === "user" ? <User size={16} /> : 
               msg.role === "system" ? <ShieldAlert size={16} /> : 
               <Bot size={16} />}
            </div>
            
            <div className={"flex flex-col " + (msg.role === "user" ? "items-end" : "items-start")}>
              <div className={"px-4 py-2 rounded-2xl whitespace-pre-wrap " + (
                msg.role === "user" ? "bg-blue-600 text-white" : 
                msg.role === "system" ? "bg-amber-50 border border-amber-200 text-gray-800" :
                "bg-white border text-gray-800"
              )}>
                {msg.isApproval && (
                  <div className="font-semibold text-amber-800 mb-2 flex items-center gap-2">
                    Supervisor Approval Required
                    {msg.issueType && <span className="bg-amber-200 text-amber-900 text-xs px-2 py-0.5 rounded-full">{msg.issueType}</span>}
                  </div>
                )}
                
                {msg.content}
                
                {msg.isApproval && (
                  <div className="mt-4 flex gap-3">
                    <button 
                      onClick={() => handleApproval("approve", msg.id)}
                      className="flex items-center gap-1 bg-green-600 text-white px-3 py-1.5 rounded text-sm hover:bg-green-700 transition"
                    >
                      <Check size={16} /> Approve Response
                    </button>
                    <button 
                      onClick={() => handleApproval("deny", msg.id)}
                      className="flex items-center gap-1 bg-red-600 text-white px-3 py-1.5 rounded text-sm hover:bg-red-700 transition"
                    >
                      <X size={16} /> Deny Response
                    </button>
                  </div>
                )}
              </div>
              
              {!msg.isApproval && msg.issueType && (
                <span className="text-xs text-gray-400 mt-1 mx-1">
                  Routed via {msg.issueType} Agent
                </span>
              )}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex gap-4 max-w-3xl">
            <div className="w-8 h-8 rounded-full bg-gray-200 text-gray-600 flex items-center justify-center shrink-0">
              <Bot size={16} />
            </div>
            <div className="px-4 py-3 rounded-2xl bg-white border text-gray-400 flex items-center gap-2">
              <div className="w-2 h-2 bg-gray-300 rounded-full animate-bounce"></div>
              <div className="w-2 h-2 bg-gray-300 rounded-full animate-bounce delay-100"></div>
              <div className="w-2 h-2 bg-gray-300 rounded-full animate-bounce delay-200"></div>
            </div>
          </div>
        )}
      </div>

      <div className="p-4 bg-white border-t">
        <form onSubmit={sendMessage} className="max-w-4xl mx-auto flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type your support request..."
            className="flex-1 border rounded-lg px-4 py-2 outline-none focus:ring-2 focus:ring-blue-500"
            disabled={isLoading}
          />
          <button 
            type="submit" 
            disabled={!input.trim() || isLoading}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition flex items-center justify-center"
          >
            <Send size={18} />
          </button>
        </form>
      </div>
    </div>
  );
}
