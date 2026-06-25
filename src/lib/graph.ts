import { workflow } from "./agent";
import { SqliteSaver } from "@langchain/langgraph-checkpoint-sqlite";
import Database from "better-sqlite3";
import path from "path";

// Initialize a singleton database checkpointer
let checkpointer: SqliteSaver;

declare global {
  var __checkpointer: SqliteSaver | undefined;
}

if (!global.__checkpointer) {
  global.__checkpointer = SqliteSaver.fromConnString(path.join(process.cwd(), "memory.db"));
}
checkpointer = global.__checkpointer;

export const appGraph = workflow.compile({ 
  checkpointer, 
  interruptBefore: ["human_approval_node"] 
});
