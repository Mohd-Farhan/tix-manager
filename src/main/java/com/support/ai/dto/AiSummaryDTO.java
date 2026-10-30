package com.support.ai.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;

/**
 * Transient AI summarization result returned by SummarizerService / AIController.
 * Not persisted — computed on demand from the ticket's current message thread.
 */
@Schema(description = "AI-generated 3-bullet summary of a ticket conversation thread")
public record AiSummaryDTO(
        @Schema(description = "Concise bullet-point summary of the ticket and conversation")
        List<String> bulletPoints
) {}

