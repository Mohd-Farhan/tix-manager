package com.support.ai;

import com.support.ai.dto.AiSummaryDTO;
import com.support.entity.Message;
import com.support.entity.Ticket;
import com.support.entity.UserRole;
import com.support.exception.ResourceNotFoundException;
import com.support.repository.MessageRepository;
import com.support.repository.TicketRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

/**
 * Generates an on-demand 3-bullet summary of a ticket conversation thread.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SummarizerService {

    private final ChatClient chatClient;
    private final TicketRepository ticketRepository;
    private final MessageRepository messageRepository;

    @Value("${app.ai.enabled:true}")
    private boolean aiEnabled;

    private static final int MAX_BULLETS = 3;

    @Transactional(readOnly = true)
    public AiSummaryDTO summarize(Long ticketId) {
        Ticket ticket = ticketRepository.findById(ticketId)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket", "id", ticketId));

        if (!aiEnabled) {
            log.debug("AI disabled (app.ai.enabled=false). Returning disabled notice for ticket id={}", ticketId);
            return new AiSummaryDTO(List.of("AI summarization is currently disabled."));
        }

        List<Message> messages = messageRepository.findByTicketIdOrderByCreatedAtAsc(ticketId);
        String conversationBlock = formatConversation(messages);

        String prompt = buildPrompt(ticket, conversationBlock);
        log.info("Generating AI summary for ticket id={} ({} message(s))", ticketId, messages.size());

        String rawResponse = chatClient.prompt()
                .user(prompt)
                .call()
                .content();

        List<String> bullets = parseBullets(rawResponse);
        if (bullets.isEmpty()) {
            throw new IllegalStateException("AI summarizer returned an empty response for ticket id=" + ticketId);
        }

        return new AiSummaryDTO(bullets);
    }

    private String formatConversation(List<Message> messages) {
        if (messages == null || messages.isEmpty()) {
            return "(no messages yet)";
        }
        return messages.stream()
                .map(m -> {
                    String role = resolveRoleLabel(m);
                    String name = m.getSender() != null ? m.getSender().getUsername() : "Unknown";
                    return String.format("[%s] %s: %s", role, name, sanitise(m.getContent()));
                })
                .collect(Collectors.joining("\n"));
    }

    private String buildPrompt(Ticket ticket, String conversationBlock) {
        try {
            String template = new ClassPathResource("prompts/summarizer.txt")
                    .getContentAsString(StandardCharsets.UTF_8);
            return template
                    .replace("{title}", sanitise(ticket.getTitle()))
                    .replace("{description}", sanitise(ticket.getDescription()))
                    .replace("{conversation}", conversationBlock);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to load summarizer prompt template", ex);
        }
    }

    private List<String> parseBullets(String rawResponse) {
        if (rawResponse == null || rawResponse.isBlank()) {
            return List.of();
        }
        return Arrays.stream(rawResponse.split("\\r?\\n"))
                .map(String::strip)
                .filter(line -> !line.isEmpty() && !line.startsWith("```"))
                .map(line -> line.replaceFirst("^(?:[-*•]+|\\d+[.)])\\s*", "").strip())
                .filter(line -> !line.isEmpty())
                .limit(MAX_BULLETS)
                .toList();
    }

    private String resolveRoleLabel(Message m) {
        String base = resolveBaseRoleLabel(m);
        return m.isInternalNote() ? "Internal Note - " + base : base;
    }

    private String resolveBaseRoleLabel(Message m) {
        if (m.isAiGenerated()) return "AI Assistant";
        if (m.getSender() == null) return "System";
        UserRole role = m.getSender().getRole();
        if (role == UserRole.CUSTOMER) return "Customer";
        if (role == UserRole.SUPPORT_AGENT) return "Agent";
        if (role == UserRole.ADMIN || role == UserRole.SYSTEM_ADMIN) return "Admin";
        return "User";
    }

    private String sanitise(String input) {
        if (input == null) return "";
        return input.replace("{", "(").replace("}", ")");
    }
}

