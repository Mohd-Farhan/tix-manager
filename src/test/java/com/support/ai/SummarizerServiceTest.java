package com.support.ai;

import com.support.ai.dto.AiSummaryDTO;
import com.support.entity.Message;
import com.support.entity.Ticket;
import com.support.entity.User;
import com.support.entity.UserRole;
import com.support.exception.ResourceNotFoundException;
import com.support.repository.MessageRepository;
import com.support.repository.TicketRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SummarizerServiceTest {

    @Mock
    private ChatClient chatClient;
    @Mock
    private ChatClient.ChatClientRequestSpec requestSpec;
    @Mock
    private ChatClient.CallResponseSpec callResponseSpec;
    @Mock
    private TicketRepository ticketRepository;
    @Mock
    private MessageRepository messageRepository;

    private SummarizerService summarizerService;
    private Ticket ticket;
    private User customer;
    private User agent;

    @BeforeEach
    void setUp() {
        summarizerService = new SummarizerService(chatClient, ticketRepository, messageRepository);
        ReflectionTestUtils.setField(summarizerService, "aiEnabled", true);

        customer = new User();
        customer.setId(1L);
        customer.setUsername("farhan_dev");
        customer.setRole(UserRole.CUSTOMER);

        agent = new User();
        agent.setId(2L);
        agent.setUsername("priya_agent");
        agent.setRole(UserRole.SUPPORT_AGENT);

        ticket = new Ticket();
        ticket.setId(50L);
        ticket.setTitle("SSO login loop");
        ticket.setDescription("Redirects endlessly back to login page");
    }

    private void stubGeminiResponse(String content) {
        when(chatClient.prompt()).thenReturn(requestSpec);
        when(requestSpec.user(anyString())).thenReturn(requestSpec);
        when(requestSpec.call()).thenReturn(callResponseSpec);
        when(callResponseSpec.content()).thenReturn(content);
    }

    @Test
    @DisplayName("summarize — formats thread and returns 3 normalized bullet points")
    void testSummarize_ReturnsThreeCleanBullets() {
        Message m1 = new Message(1L, ticket, customer, "Still seeing redirect loop.", false);
        Message m2 = new Message(2L, ticket, agent, "Try clearing cookies.", true);

        when(ticketRepository.findById(50L)).thenReturn(Optional.of(ticket));
        when(messageRepository.findByTicketIdOrderByCreatedAtAsc(50L)).thenReturn(List.of(m1, m2));
        stubGeminiResponse("- Customer experiences SSO redirect loop.\n* AI Assistant suggested clearing cookies.\n3. Agent should verify IdP callback URL.\n- Extra 4th bullet ignored");

        AiSummaryDTO result = summarizerService.summarize(50L);

        assertThat(result.bulletPoints()).containsExactly(
                "Customer experiences SSO redirect loop.",
                "AI Assistant suggested clearing cookies.",
                "Agent should verify IdP callback URL."
        );

        ArgumentCaptor<String> promptCaptor = ArgumentCaptor.forClass(String.class);
        verify(requestSpec).user(promptCaptor.capture());
        assertThat(promptCaptor.getValue())
                .contains("[Customer] farhan_dev: Still seeing redirect loop.")
                .contains("[AI Assistant] priya_agent: Try clearing cookies.");
    }

    @Test
    @DisplayName("summarize — throws ResourceNotFoundException for unknown ticket")
    void testSummarize_TicketNotFound() {
        when(ticketRepository.findById(999L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> summarizerService.summarize(999L))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    @DisplayName("summarize — returns disabled notice without calling ChatClient when app.ai.enabled=false")
    void testSummarize_DisabledReturnsNotice() {
        ReflectionTestUtils.setField(summarizerService, "aiEnabled", false);
        when(ticketRepository.findById(50L)).thenReturn(Optional.of(ticket));

        AiSummaryDTO result = summarizerService.summarize(50L);

        assertThat(result.bulletPoints()).containsExactly("AI summarization is currently disabled.");
        verifyNoInteractions(chatClient);
    }

    @Test
    @DisplayName("summarize — labels internal staff notes distinctly for staff summary")
    void testSummarize_LabelsInternalNotes() {
        Message note = new Message(3L, ticket, agent, "Internal IdP check complete", false, true);

        when(ticketRepository.findById(50L)).thenReturn(Optional.of(ticket));
        when(messageRepository.findByTicketIdOrderByCreatedAtAsc(50L)).thenReturn(List.of(note));
        stubGeminiResponse("- Internal IdP check completed by agent.");

        summarizerService.summarize(50L);

        ArgumentCaptor<String> promptCaptor = ArgumentCaptor.forClass(String.class);
        verify(requestSpec).user(promptCaptor.capture());
        assertThat(promptCaptor.getValue())
                .contains("[Internal Note - Agent] priya_agent: Internal IdP check complete");
    }
}
