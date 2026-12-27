import {
  runMyzonAgent,
  handlePendingActionConfirmation,
} from "../agents/myzon.agent.js";
import {
  listAuthorizedConversations,
  getAuthorizedConversation,
  deleteAuthorizedConversation,
} from "../memory/conversation.memory.js";
import { ingestKnowledgeBase } from "./rag.service.js";

export const processChatTurn = (params) => runMyzonAgent(params);

export const confirmAction = (params) => handlePendingActionConfirmation(params);

export const getUserConversations = (params) => listAuthorizedConversations(params);

export const getConversationById = (params) => getAuthorizedConversation(params);

export const removeConversationById = (params) => deleteAuthorizedConversation(params);

export const warmKnowledgeBase = () => ingestKnowledgeBase({ forceEmbeddings: false });
