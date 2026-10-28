package com.support.ai.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Size;

/**
 * Optional request body for AI reply drafting, allowing an agent to supply rough notes
 * or instructions that Gemini incorporates into a customer-ready reply.
 */
@Schema(description = "Optional agent notes to incorporate into an AI-generated reply draft")
public record SuggestReplyRequest(
        @Schema(description = "Optional rough notes or instructions from the support agent")
        @Size(max = 2000, message = "Agent notes must not exceed 2000 characters")
        String agentInput
) {}
