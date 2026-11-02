package com.support.controller;

import com.support.ai.AutoResponderService;
import com.support.ai.SummarizerService;
import com.support.ai.dto.AiSummaryDTO;
import com.support.ai.dto.SuggestReplyRequest;
import com.support.ai.dto.SuggestedReplyDTO;
import com.support.ai.dto.TriageResultDTO;
import com.support.dto.TicketResponse;
import com.support.service.TicketService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Staff-only REST endpoints for AI ticket summaries, triage insights, and reply drafts.
 */
@Slf4j
@RestController
@RequestMapping("/api/ai")
@RequiredArgsConstructor
@Tag(name = "AI Agents", description = "Endpoints for AI-powered ticket summarization and triage insights")
public class AIController {

    private final AutoResponderService autoResponderService;
    private final SummarizerService summarizerService;
    private final TicketService ticketService;

    @Operation(
            summary = "Generate AI reply draft for support agent",
            description = "Uses Gemini to draft a contextual customer reply incorporating optional agent notes without posting it to the ticket."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Reply draft generated successfully"),
            @ApiResponse(responseCode = "400", description = "Validation failure or AI disabled"),
            @ApiResponse(responseCode = "403", description = "Forbidden: Requires SUPPORT_AGENT, ADMIN, or SYSTEM_ADMIN role"),
            @ApiResponse(responseCode = "404", description = "Ticket not found")
    })
    @PostMapping("/tickets/{ticketId}/suggest-reply")
    @PreAuthorize("hasAnyRole('SUPPORT_AGENT', 'ADMIN', 'SYSTEM_ADMIN')")
    public ResponseEntity<SuggestedReplyDTO> suggestReply(
            @PathVariable Long ticketId,
            @Valid @RequestBody(required = false) SuggestReplyRequest request) {
        String agentInput = request != null ? request.agentInput() : null;
        log.info("REST: Generating AI reply draft for ticket id={} (hasAgentInput={})",
                ticketId, agentInput != null && !agentInput.isBlank());
        return ResponseEntity.ok(autoResponderService.suggestReply(ticketId, agentInput));
    }

    @Operation(
            summary = "Summarize ticket conversation thread",
            description = "Generates a concise 3-bullet summary of the ticket and its messages using Gemini. Restricted to Support Agent and Admin roles."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Summary generated successfully"),
            @ApiResponse(responseCode = "403", description = "Forbidden: Requires SUPPORT_AGENT, ADMIN, or SYSTEM_ADMIN role"),
            @ApiResponse(responseCode = "404", description = "Ticket not found")
    })
    @GetMapping("/tickets/{ticketId}/summary")
    @PreAuthorize("hasAnyRole('SUPPORT_AGENT', 'ADMIN', 'SYSTEM_ADMIN')")
    public ResponseEntity<AiSummaryDTO> getTicketSummary(@PathVariable Long ticketId) {
        log.info("REST: Generating AI summary for ticket id={}", ticketId);
        return ResponseEntity.ok(summarizerService.summarize(ticketId));
    }

    @Operation(
            summary = "Get saved AI triage insights for ticket",
            description = "Returns the AI-classified category, sentiment, and advisory priority stored on the ticket."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Triage insights retrieved"),
            @ApiResponse(responseCode = "403", description = "Forbidden: Requires SUPPORT_AGENT, ADMIN, or SYSTEM_ADMIN role"),
            @ApiResponse(responseCode = "404", description = "Ticket not found")
    })
    @GetMapping("/tickets/{ticketId}/triage")
    @PreAuthorize("hasAnyRole('SUPPORT_AGENT', 'ADMIN', 'SYSTEM_ADMIN')")
    public ResponseEntity<TriageResultDTO> getTicketTriage(@PathVariable Long ticketId) {
        log.info("REST: Fetching saved AI triage for ticket id={}", ticketId);
        TicketResponse ticket = ticketService.getTicketById(ticketId);
        return ResponseEntity.ok(new TriageResultDTO(
                ticket.getAiCategory(),
                ticket.getAiSentiment(),
                ticket.getAiPrioritySuggestion()
        ));
    }
}

