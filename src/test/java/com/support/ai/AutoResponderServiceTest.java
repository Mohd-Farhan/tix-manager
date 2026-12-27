package com.support.ai;

import com.support.ai.dto.SuggestedReplyDTO;
import com.support.entity.Message;
import com.support.entity.Ticket;
import com.support.entity.User;
import com.support.entity.UserRole;
import com.support.exception.InvalidOperationException;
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
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AutoResponderServiceTest {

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

    private AutoResponderService autoResponderService;
    private User customer;
    private User agent;
    private Ticket ticket;

    @BeforeEach
    void setUp() {
        autoResponderService = new AutoResponderService(chatClient, ticketRepository, messageRepository);
        ReflectionTestUtils.setField(autoResponderService, "aiEnabled", true);

        customer = new User();
        customer.setId(1L);
        customer.setUsername("farhan_dev");
        customer.setRole(UserRole.CUSTOMER);

        agent = new User();
        agent.setId(2L);
        agent.setUsername("priya_agent");
        agent.setRole(UserRole.SUPPORT_AGENT);

        ticket = new Ticket();
        ticket.setId(100L);
        ticket.setTitle("Cannot export CSV");
        ticket.setDescription("Export button freezes on Chrome");
        ticket.setCustomer(customer);
        ticket.setAssignedAgent(agent);
    }

    private void stubGeminiResponse(String content) {
        when(chatClient.prompt()).thenReturn(requestSpec);
        when(requestSpec.user(anyString())).thenReturn(requestSpec);
        when(requestSpec.call()).thenReturn(callResponseSpec);
        when(callResponseSpec.content()).thenReturn(content);
    }

    @Test
    @DisplayName("respondAsync — saves AI-generated Message when customer posts and Gemini replies")
    void testRespondAsync_SavesAiReply() {
        Message customerMsg = new Message();
        customerMsg.setId(1L);
        customerMsg.setTicket(ticket);
        customerMsg.setSender(customer);
        customerMsg.setContent("Have tried clearing cache already.");

        when(messageRepository.findByTicketIdOrderByCreatedAtAsc(100L)).thenReturn(List.of(customerMsg));
        stubGeminiResponse("Please try opening an incognito window and testing the CSV export again.");

        autoResponderService.respondAsync(ticket, 1L);

        ArgumentCaptor<Message> msgCaptor = ArgumentCaptor.forClass(Message.class);
        verify(messageRepository).save(msgCaptor.capture());

        Message saved = msgCaptor.getValue();
        assertThat(saved.isAiGenerated()).isTrue();
        assertThat(saved.getSender()).isEqualTo(agent);
        assertThat(saved.getTicket()).isEqualTo(ticket);
        assertThat(saved.getContent()).contains("incognito window");
    }

    @Test
    @DisplayName("respondAsync — skips saving when Gemini returns ESCALATE")
    void testRespondAsync_SkipsOnEscalate() {
        when(messageRepository.findByTicketIdOrderByCreatedAtAsc(100L)).thenReturn(List.of());
        stubGeminiResponse("  ESCALATE  ");

        autoResponderService.respondAsync(ticket, 1L);

        verify(messageRepository, never()).save(any());
    }

    @Test
    @DisplayName("respondAsync — skips when sender is not the ticket customer (prevents loops)")
    void testRespondAsync_SkipsNonCustomerSender() {
        autoResponderService.respondAsync(ticket, 2L);

        verifyNoInteractions(chatClient);
        verify(messageRepository, never()).save(any());
    }

    @Test
    @DisplayName("respondAsync — skips when ticket has no assigned agent")
    void testRespondAsync_SkipsWhenUnassigned() {
        ticket.setAssignedAgent(null);

        autoResponderService.respondAsync(ticket, 1L);

        verifyNoInteractions(chatClient);
        verify(messageRepository, never()).save(any());
    }

    @Test
    @DisplayName("respondAsync — no-ops when app.ai.enabled=false")
    void testRespondAsync_DisabledNoOp() {
        ReflectionTestUtils.setField(autoResponderService, "aiEnabled", false);

        autoResponderService.respondAsync(ticket, 1L);

        verifyNoInteractions(chatClient);
        verify(messageRepository, never()).save(any());
    }

    @Test
    @DisplayName("suggestReply — generates reply incorporating sanitised agent notes without saving a Message")
    void testSuggestReply_IncorporatesAgentInputWithoutSaving() {
        when(ticketRepository.findById(100L)).thenReturn(Optional.of(ticket));
        when(messageRepository.findByTicketIdOrderByCreatedAtAsc(100L)).thenReturn(List.of());
        stubGeminiResponse("Hi farhan_dev, your refund has been approved and will arrive in 3-5 business days.");

        SuggestedReplyDTO result = autoResponderService.suggestReply(100L, "refund approved {3-5 days}");

        assertThat(result.suggestedReply()).contains("3-5 business days");
        ArgumentCaptor<String> promptCaptor = ArgumentCaptor.forClass(String.class);
        verify(requestSpec).user(promptCaptor.capture());
        assertThat(promptCaptor.getValue())
                .contains("refund approved (3-5 days)")
                .doesNotContain("{3-5 days}");
        verify(messageRepository, never()).save(any());
    }

    @Test
    @DisplayName("suggestReply — passes (none) when agentInput is null or blank")
    void testSuggestReply_WithoutAgentInput() {
        when(ticketRepository.findById(100L)).thenReturn(Optional.of(ticket));
        when(messageRepository.findByTicketIdOrderByCreatedAtAsc(100L)).thenReturn(List.of());
        stubGeminiResponse("Could you share your Chrome version so we can investigate?");

        SuggestedReplyDTO result = autoResponderService.suggestReply(100L, "   ");

        assertThat(result.suggestedReply()).contains("Chrome version");
        ArgumentCaptor<String> promptCaptor = ArgumentCaptor.forClass(String.class);
        verify(requestSpec).user(promptCaptor.capture());
        assertThat(promptCaptor.getValue()).contains("Agent Notes / Instructions (may be empty):\n(none)");
    }

    @Test
    @DisplayName("suggestReply — throws ResourceNotFoundException when ticket missing")
    void testSuggestReply_MissingTicketThrows404() {
        when(ticketRepository.findById(999L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> autoResponderService.suggestReply(999L, null))
                .isInstanceOf(ResourceNotFoundException.class);
        verifyNoInteractions(chatClient);
    }

    @Test
    @DisplayName("suggestReply — throws InvalidOperationException when app.ai.enabled=false")
    void testSuggestReply_DisabledThrows400() {
        when(ticketRepository.findById(100L)).thenReturn(Optional.of(ticket));
        ReflectionTestUtils.setField(autoResponderService, "aiEnabled", false);

        assertThatThrownBy(() -> autoResponderService.suggestReply(100L, "notes"))
                .isInstanceOf(InvalidOperationException.class);
        verifyNoInteractions(chatClient);
    }

    @Test
    @DisplayName("suggestReply — filters out internal staff notes from conversation prompt context")
    void testSuggestReply_ExcludesInternalNotes() {
        Message publicMsg = new Message();
        publicMsg.setId(1L);
        publicMsg.setTicket(ticket);
        publicMsg.setSender(customer);
        publicMsg.setContent("Public customer question");
        publicMsg.setInternalNote(false);

        Message secretNote = new Message();
        secretNote.setId(2L);
        secretNote.setTicket(ticket);
        secretNote.setSender(agent);
        secretNote.setContent("SECRET_STAFF_ONLY_DIAGNOSIS");
        secretNote.setInternalNote(true);

        when(ticketRepository.findById(100L)).thenReturn(Optional.of(ticket));
        when(messageRepository.findByTicketIdOrderByCreatedAtAsc(100L)).thenReturn(List.of(publicMsg, secretNote));
        stubGeminiResponse("Safe customer reply.");

        autoResponderService.suggestReply(100L, null);

        ArgumentCaptor<String> promptCaptor = ArgumentCaptor.forClass(String.class);
        verify(requestSpec).user(promptCaptor.capture());
        assertThat(promptCaptor.getValue())
                .contains("Public customer question")
                .doesNotContain("SECRET_STAFF_ONLY_DIAGNOSIS");
    }
}
