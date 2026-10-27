package com.support.ai;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.support.entity.Ticket;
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

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TriageAgentServiceTest {

    @Mock
    private ChatClient chatClient;
    @Mock
    private ChatClient.ChatClientRequestSpec requestSpec;
    @Mock
    private ChatClient.CallResponseSpec callResponseSpec;
    @Mock
    private TicketRepository ticketRepository;

    private TriageAgentService triageAgentService;
    private Ticket ticket;

    @BeforeEach
    void setUp() {
        triageAgentService = new TriageAgentService(chatClient, ticketRepository, new ObjectMapper());
        ReflectionTestUtils.setField(triageAgentService, "aiEnabled", true);

        ticket = new Ticket();
        ticket.setId(10L);
        ticket.setTitle("Payment failed twice");
        ticket.setDescription("My card was charged twice on invoice #99");
    }

    private void stubGeminiResponse(String content) {
        when(chatClient.prompt()).thenReturn(requestSpec);
        when(requestSpec.user(anyString())).thenReturn(requestSpec);
        when(requestSpec.call()).thenReturn(callResponseSpec);
        when(callResponseSpec.content()).thenReturn(content);
    }

    @Test
    @DisplayName("triageAsync — parses JSON and saves normalised AI fields onto Ticket")
    void testTriageAsync_ParsesJsonAndSavesTicket() {
        stubGeminiResponse("{\"category\":\"billing\",\"sentiment\":\"frustrated\",\"priority\":\"urgent\"}");
        when(ticketRepository.findById(10L)).thenReturn(Optional.of(ticket));

        triageAgentService.triageAsync(ticket);

        ArgumentCaptor<Ticket> savedCaptor = ArgumentCaptor.forClass(Ticket.class);
        verify(ticketRepository).save(savedCaptor.capture());

        Ticket saved = savedCaptor.getValue();
        assertThat(saved.getAiCategory()).isEqualTo("BILLING");
        assertThat(saved.getAiSentiment()).isEqualTo("FRUSTRATED");
        assertThat(saved.getAiPrioritySuggestion()).isEqualTo("URGENT");
    }

    @Test
    @DisplayName("triageAsync — strips markdown code fences around JSON response")
    void testTriageAsync_StripsMarkdownCodeFences() {
        stubGeminiResponse("```json\n{\"category\":\"TECHNICAL\",\"sentiment\":\"NEGATIVE\",\"priority\":\"HIGH\"}\n```");
        when(ticketRepository.findById(10L)).thenReturn(Optional.of(ticket));

        triageAgentService.triageAsync(ticket);

        verify(ticketRepository).save(ticket);
        assertThat(ticket.getAiCategory()).isEqualTo("TECHNICAL");
        assertThat(ticket.getAiSentiment()).isEqualTo("NEGATIVE");
        assertThat(ticket.getAiPrioritySuggestion()).isEqualTo("HIGH");
    }

    @Test
    @DisplayName("triageAsync — no-ops silently when app.ai.enabled=false")
    void testTriageAsync_DisabledNoOp() {
        ReflectionTestUtils.setField(triageAgentService, "aiEnabled", false);

        triageAgentService.triageAsync(ticket);

        verifyNoInteractions(chatClient);
        verifyNoInteractions(ticketRepository);
    }

    @Test
    @DisplayName("triageAsync — swallows malformed JSON without crashing ticket lifecycle")
    void testTriageAsync_MalformedJsonDoesNotThrow() {
        stubGeminiResponse("not valid json");

        assertThatCode(() -> triageAgentService.triageAsync(ticket)).doesNotThrowAnyException();
        verify(ticketRepository, never()).save(any());
    }
}
