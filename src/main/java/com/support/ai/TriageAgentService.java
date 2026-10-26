package com.support.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.support.ai.dto.TriageResultDTO;
import com.support.config.AsyncConfig;
import com.support.entity.Ticket;
import com.support.repository.TicketRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;

/**
 * Asynchronously classifies newly created tickets and saves advisory AI triage fields.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class TriageAgentService {

    private final ChatClient chatClient;
    private final TicketRepository ticketRepository;
    private final ObjectMapper objectMapper;

    @Value("${app.ai.enabled:true}")
    private boolean aiEnabled;

    /** Runs in a separate transaction so async triage failures never affect ticket creation. */
    @Async(AsyncConfig.AUDIT_EXECUTOR)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void triageAsync(Ticket ticket) {
        if (!aiEnabled) {
            log.debug("AI disabled (app.ai.enabled=false). Skipping triage for ticket id={}", ticket.getId());
            return;
        }

        log.info("Starting AI triage for ticket id={}", ticket.getId());

        try {
            TriageResultDTO result = callGemini(ticket.getTitle(), ticket.getDescription());

            // Re-attach inside the REQUIRES_NEW transaction
            Ticket managed = ticketRepository.findById(ticket.getId()).orElse(null);
            if (managed == null) {
                log.warn("Ticket id={} not found during AI triage save. Possibly deleted.", ticket.getId());
                return;
            }

            managed.setAiCategory(normalise(result.category()));
            managed.setAiSentiment(normalise(result.sentiment()));
            managed.setAiPrioritySuggestion(normalise(result.prioritySuggestion()));
            ticketRepository.save(managed);

            log.info("AI triage complete for ticket id={}: category={}, sentiment={}, priority={}",
                    ticket.getId(), managed.getAiCategory(), managed.getAiSentiment(), managed.getAiPrioritySuggestion());

        } catch (Exception e) {
            log.warn("AI triage failed for ticket id={}: {}", ticket.getId(), e.getMessage());
        }
    }

    private TriageResultDTO callGemini(String title, String description) throws Exception {
        String promptTemplate = loadPromptTemplate();
        String prompt = promptTemplate
                .replace("{title}", sanitiseForPrompt(title))
                .replace("{description}", sanitiseForPrompt(description));

        String rawResponse = chatClient.prompt()
                .user(prompt)
                .call()
                .content();

        return parseTriageResponse(rawResponse);
    }

    private TriageResultDTO parseTriageResponse(String raw) throws Exception {
        if (raw == null || raw.isBlank()) {
            throw new IllegalArgumentException("Empty response from Gemini");
        }

        // Strip markdown fences when the model wraps JSON output despite prompt rules
        String cleaned = raw.strip();
        if (cleaned.startsWith("```")) {
            cleaned = cleaned.replaceAll("(?s)^```[a-zA-Z]*\\n?", "").replaceAll("```$", "").strip();
        }

        JsonNode node = objectMapper.readTree(cleaned);

        String category = node.path("category").asText(null);
        String sentiment = node.path("sentiment").asText(null);
        String priority  = node.path("priority").asText(null);

        if (category == null || sentiment == null || priority == null) {
            throw new IllegalArgumentException("Incomplete JSON from Gemini: " + cleaned);
        }

        return new TriageResultDTO(category, sentiment, priority);
    }

    private String loadPromptTemplate() throws Exception {
        ClassPathResource resource = new ClassPathResource("prompts/triage.txt");
        return resource.getContentAsString(StandardCharsets.UTF_8);
    }

    private String normalise(String value) {
        return value == null ? null : value.trim().toUpperCase();
    }

    // Replace braces to avoid colliding with prompt template placeholders
    private String sanitiseForPrompt(String input) {
        if (input == null) return "";
        return input.replace("{", "(").replace("}", ")");
    }
}
