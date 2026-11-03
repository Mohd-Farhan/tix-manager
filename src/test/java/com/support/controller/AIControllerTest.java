package com.support.controller;

import com.support.ai.AutoResponderService;
import com.support.ai.SummarizerService;
import com.support.ai.dto.AiSummaryDTO;
import com.support.ai.dto.SuggestedReplyDTO;
import com.support.config.GlobalExceptionHandler;
import com.support.dto.TicketResponse;
import com.support.exception.InvalidOperationException;
import com.support.exception.ResourceNotFoundException;
import com.support.security.JwtService;
import com.support.service.TicketService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = AIController.class)
@AutoConfigureMockMvc(addFilters = false)
@Import({GlobalExceptionHandler.class, AIControllerTest.MethodSecurityConfig.class})
class AIControllerTest {

    @TestConfiguration
    @EnableMethodSecurity
    static class MethodSecurityConfig {
    }

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private AutoResponderService autoResponderService;

    @MockBean
    private SummarizerService summarizerService;

    @MockBean
    private TicketService ticketService;

    @MockBean
    private JwtService jwtService;

    @MockBean
    private UserDetailsService userDetailsService;

    @Test
    @WithMockUser(roles = "SUPPORT_AGENT")
    @DisplayName("GET /api/ai/tickets/{id}/summary — 200 OK for SUPPORT_AGENT")
    void testGetSummary_AgentAllowed() throws Exception {
        when(summarizerService.summarize(1L)).thenReturn(
                new AiSummaryDTO(List.of("Bullet 1", "Bullet 2", "Bullet 3")));

        mockMvc.perform(get("/api/ai/tickets/1/summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bulletPoints.length()").value(3))
                .andExpect(jsonPath("$.bulletPoints[0]").value("Bullet 1"));
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    @DisplayName("GET /api/ai/tickets/{id}/triage — 200 OK for ADMIN with saved triage fields")
    void testGetTriage_AdminAllowed() throws Exception {
        TicketResponse response = TicketResponse.builder()
                .id(1L)
                .aiCategory("TECHNICAL")
                .aiSentiment("FRUSTRATED")
                .aiPrioritySuggestion("URGENT")
                .build();
        when(ticketService.getTicketById(1L)).thenReturn(response);

        mockMvc.perform(get("/api/ai/tickets/1/triage"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.category").value("TECHNICAL"))
                .andExpect(jsonPath("$.sentiment").value("FRUSTRATED"))
                .andExpect(jsonPath("$.prioritySuggestion").value("URGENT"));
    }

    @Test
    @WithMockUser(roles = "CUSTOMER")
    @DisplayName("GET /api/ai/tickets/{id}/summary — 403 Forbidden for CUSTOMER")
    void testGetSummary_CustomerForbidden() throws Exception {
        mockMvc.perform(get("/api/ai/tickets/1/summary"))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(roles = "CUSTOMER")
    @DisplayName("GET /api/ai/tickets/{id}/triage — 403 Forbidden for CUSTOMER")
    void testGetTriage_CustomerForbidden() throws Exception {
        mockMvc.perform(get("/api/ai/tickets/1/triage"))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(roles = "SUPPORT_AGENT")
    @DisplayName("GET /api/ai/tickets/{id}/summary — 404 Not Found when ticket missing")
    void testGetSummary_NotFound() throws Exception {
        when(summarizerService.summarize(999L))
                .thenThrow(new ResourceNotFoundException("Ticket", "id", 999L));

        mockMvc.perform(get("/api/ai/tickets/999/summary"))
                .andExpect(status().isNotFound());
    }

    @Test
    @WithMockUser(roles = "SUPPORT_AGENT")
    @DisplayName("POST /api/ai/tickets/{id}/suggest-reply — 200 OK with agentInput for SUPPORT_AGENT")
    void testSuggestReply_WithAgentInputAllowed() throws Exception {
        when(autoResponderService.suggestReply(1L, "refund in 3 days"))
                .thenReturn(new SuggestedReplyDTO("Hi, your refund will be processed in 3 days."));

        mockMvc.perform(post("/api/ai/tickets/1/suggest-reply")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"agentInput\":\"refund in 3 days\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.suggestedReply").value("Hi, your refund will be processed in 3 days."));
    }

    @Test
    @WithMockUser(roles = "SYSTEM_ADMIN")
    @DisplayName("POST /api/ai/tickets/{id}/suggest-reply — 200 OK without body for SYSTEM_ADMIN")
    void testSuggestReply_EmptyBodyAllowed() throws Exception {
        when(autoResponderService.suggestReply(1L, null))
                .thenReturn(new SuggestedReplyDTO("Please share your browser logs."));

        mockMvc.perform(post("/api/ai/tickets/1/suggest-reply"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.suggestedReply").value("Please share your browser logs."));
    }

    @Test
    @WithMockUser(roles = "CUSTOMER")
    @DisplayName("POST /api/ai/tickets/{id}/suggest-reply — 403 Forbidden for CUSTOMER")
    void testSuggestReply_CustomerForbidden() throws Exception {
        mockMvc.perform(post("/api/ai/tickets/1/suggest-reply")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"agentInput\":\"hi\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(roles = "SUPPORT_AGENT")
    @DisplayName("POST /api/ai/tickets/{id}/suggest-reply — 400 Bad Request when AI disabled")
    void testSuggestReply_AiDisabledReturns400() throws Exception {
        when(autoResponderService.suggestReply(1L, null))
                .thenThrow(new InvalidOperationException("AI reply suggestions are currently disabled."));

        mockMvc.perform(post("/api/ai/tickets/1/suggest-reply"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("AI reply suggestions are currently disabled."));
    }
}
