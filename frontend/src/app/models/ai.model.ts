export interface AiSummaryDto {
  bulletPoints: string[];
}

export interface TriageResultDto {
  category?: string | null;
  sentiment?: string | null;
  prioritySuggestion?: string | null;
}

export interface SuggestReplyRequest {
  agentInput?: string;
}

export interface SuggestedReplyDto {
  suggestedReply: string;
}
