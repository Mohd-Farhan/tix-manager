package com.support.ai;

import com.support.ai.dto.SuggestedReplyDTO;
import com.support.config.AsyncConfig;
import com.support.entity.Message;
import com.support.entity.Ticket;
import com.support.entity.User;
import com.support.entity.UserRole;
import com.support.exception.InvalidOperationException;
import com.support.exception.ResourceNotFoundException;
import com.support.repository.MessageRepository;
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
import java.util.List;
import java.util.stream.Collectors;

/**
 * Handles asynchronous auto-replies to customer messages and synchronous draft generation for staff.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AutoResponderService {

    private final ChatClient chatClient;
    private final TicketRepository ticketRepository;
    private final MessageRepository messageRepository;

    @Value("${app.ai.enabled:true}")
    private boolean aiEnabled;

    private static final int MAX_CONTEXT_MESSAGES = 10;
    private static final String ESCALATE_TOKEN = "ESCALATE";

    @Async(AsyncConfig.AUDIT_EXECUTOR)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void respondAsync(Ticket ticket, Long senderId) {
        if (!aiEnabled) {
            log.debug("AI disabled. Skipping auto-response for ticket id={}", ticket.getId());
            return;
        }

        // Only reply to customer messages to prevent AI-to-AI feedback loops
        if (ticket.getCustomer() == null || !senderId.equals(ticket.getCustomer().getId())) {
            log.debug("Sender id={} is not the customer. Skipping auto-response for ticket id={}", senderId, ticket.getId());
            return;
        }

        // Message.sender is non-nullable, so auto-replies require an assigned agent
        User agent = ticket.getAssignedAgent();
        if (agent == null) {
            log.debug("No assigned agent on ticket id={}. Skipping auto-response.", ticket.getId());
            return;
        }

        log.info("Starting AI auto-response for ticket id={}", ticket.getId());

        try {
            String aiReply = callGemini(ticket);

            if (aiReply == null || aiReply.isBlank() || aiReply.strip().equalsIgnoreCase(ESCALATE_TOKEN)) {
                log.info("AI deferred to human agent for ticket id={} (ESCALATE)", ticket.getId());
                return;
            }

            Message aiMessage = new Message();
            aiMessage.setTicket(ticket);
            aiMessage.setSender(agent);
            aiMessage.setContent(aiReply.strip());
            aiMessage.setAiGenerated(true);
            messageRepository.save(aiMessage);

            log.info("AI auto-response posted as message id={} on ticket id={}", aiMessage.getId(), ticket.getId());

        } catch (Exception e) {
            log.warn("AI auto-response failed for ticket id={}: {}", ticket.getId(), e.getMessage());
        }
    }

    /** Drafts a customer reply without saving it, incorporating optional agent notes. */
    @Transactional(readOnly = true)
    public SuggestedReplyDTO suggestReply(Long ticketId, String agentInput) {
        Ticket ticket = ticketRepository.findById(ticketId)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket", "id", ticketId));

        if (!aiEnabled) {
            throw new InvalidOperationException("AI reply suggestions are currently disabled.");
        }

        String normalizedNotes = (agentInput != null && !agentInput.isBlank())
                ? sanitise(agentInput.strip())
                : "(none)";

        String prompt = buildPrompt("prompts/suggest-reply.txt", ticket)
                .replace("{agentNotes}", normalizedNotes);

        log.info("Generating AI reply suggestion for ticket id={} (hasAgentNotes={})",
                ticketId, !"(none)".equals(normalizedNotes));

        String reply = chatClient.prompt()
                .user(prompt)
                .call()
                .content();

        if (reply == null || reply.isBlank()) {
            throw new IllegalStateException("AI reply generator returned an empty response for ticket id=" + ticketId);
        }

        return new SuggestedReplyDTO(reply.strip());
    }

    private String callGemini(Ticket ticket) throws Exception {
        String prompt = buildPrompt("prompts/auto-responder.txt", ticket);

        return chatClient.prompt()
                .user(prompt)
                .call()
                .content();
    }

    private String buildPrompt(String templatePath, Ticket ticket) {
        String promptTemplate = loadPromptTemplate(templatePath);
        String conversationBlock = buildConversationBlock(ticket.getId());

        return promptTemplate
                .replace("{title}", sanitise(ticket.getTitle()))
                .replace("{description}", sanitise(ticket.getDescription()))
                .replace("{conversation}", conversationBlock);
    }

    private String buildConversationBlock(Long ticketId) {
        // Internal staff notes must never leak into customer-facing auto-replies or draft suggestions
        List<Message> recentMessages = messageRepository.findByTicketIdOrderByCreatedAtAsc(ticketId).stream()
                .filter(m -> !m.isInternalNote())
                .toList();
        if (recentMessages.size() > MAX_CONTEXT_MESSAGES) {
            recentMessages = recentMessages.subList(recentMessages.size() - MAX_CONTEXT_MESSAGES, recentMessages.size());
        }

        String conversationBlock = recentMessages.stream()
                .map(m -> {
                    String role = resolveRoleLabel(m);
                    String name = m.getSender() != null ? m.getSender().getUsername() : "Unknown";
                    return String.format("[%s] %s: %s", role, name, sanitise(m.getContent()));
                })
                .collect(Collectors.joining("\n"));

        return conversationBlock.isEmpty() ? "(no messages yet)" : conversationBlock;
    }

    private String resolveRoleLabel(Message m) {
        if (m.isAiGenerated()) return "AI Assistant";
        if (m.getSender() == null) return "System";
        UserRole role = m.getSender().getRole();
        if (role == UserRole.CUSTOMER) return "Customer";
        if (role == UserRole.SUPPORT_AGENT) return "Agent";
        if (role == UserRole.ADMIN || role == UserRole.SYSTEM_ADMIN) return "Admin";
        return "User";
    }

    private String loadPromptTemplate(String resourcePath) {
        try {
            ClassPathResource resource = new ClassPathResource(resourcePath);
            return resource.getContentAsString(StandardCharsets.UTF_8);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to load prompt template: " + resourcePath, ex);
        }
    }

    private String sanitise(String input) {
        if (input == null) return "";
        return input.replace("{", "(").replace("}", ")");
    }
}
