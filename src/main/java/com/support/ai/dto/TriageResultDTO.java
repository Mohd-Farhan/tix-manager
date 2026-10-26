package com.support.ai.dto;

/** Transient AI triage output persisted onto Ticket columns by TriageAgentService. */
public record TriageResultDTO(
        String category,
        String sentiment,
        String prioritySuggestion
) {}
