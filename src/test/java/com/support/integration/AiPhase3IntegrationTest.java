package com.support.integration;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.support.dto.CreateTicketRequest;
import com.support.dto.LoginDTO;
import com.support.entity.TicketPriority;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class AiPhase3IntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    private String login(String username, String password) throws Exception {
        LoginDTO dto = new LoginDTO();
        dto.setUsername(username);
        dto.setPassword(password);

        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dto)))
                .andExpect(status().isOk())
                .andReturn();

        return objectMapper.readTree(result.getResponse().getContentAsString())
                .get("token").asText();
    }

    @Test
    @DisplayName("Phase 3 Security & Disabled AI Smoke: customer ticket creation + RBAC on /api/ai/**")
    void testPhase3AiEndpointsAndDisabledTriage() throws Exception {
        String customerToken = login("farhan_dev", "customer123");
        String agentToken = login("priya_agent", "agent123");
        String adminToken = login("admin", "admin123");
        String sysAdminToken = login("sysadmin", "sysadmin123");

        CreateTicketRequest createReq = CreateTicketRequest.builder()
                .title("Phase 3 test ticket")
                .description("Verifying AI disabled fallback behavior")
                .priority(TicketPriority.MEDIUM)
                .build();

        MvcResult createResult = mockMvc.perform(post("/api/tickets")
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(createReq)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.aiCategory").value(nullValue()))
                .andExpect(jsonPath("$.aiSentiment").value(nullValue()))
                .andExpect(jsonPath("$.aiPrioritySuggestion").value(nullValue()))
                .andReturn();

        long ticketId = objectMapper.readTree(createResult.getResponse().getContentAsString())
                .get("id").asLong();

        mockMvc.perform(get("/api/ai/tickets/" + ticketId + "/summary"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/ai/tickets/" + ticketId + "/summary")
                        .header("Authorization", "Bearer " + customerToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/ai/tickets/" + ticketId + "/triage")
                        .header("Authorization", "Bearer " + customerToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/ai/tickets/" + ticketId + "/summary")
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bulletPoints[0]").value("AI summarization is currently disabled."));

        mockMvc.perform(get("/api/ai/tickets/" + ticketId + "/triage")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.category").value(nullValue()));

        // SYSTEM_ADMIN requires TicketSecurity ticket access plus /api/ai/** role access
        mockMvc.perform(get("/api/tickets")
                        .header("Authorization", "Bearer " + sysAdminToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/tickets/admin/all")
                        .header("Authorization", "Bearer " + sysAdminToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/users/agents")
                        .header("Authorization", "Bearer " + sysAdminToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/tickets/" + ticketId)
                        .header("Authorization", "Bearer " + sysAdminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(ticketId));

        mockMvc.perform(get("/api/tickets/" + ticketId + "/messages")
                        .header("Authorization", "Bearer " + sysAdminToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/tickets/" + ticketId + "/attachments")
                        .header("Authorization", "Bearer " + sysAdminToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/ai/tickets/" + ticketId + "/summary")
                        .header("Authorization", "Bearer " + sysAdminToken))
                .andExpect(status().isOk());

        // Verify ADMIN has identical access across oversight and ticket-detail endpoints
        mockMvc.perform(get("/api/tickets")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/tickets/admin/all")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/users/agents")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/tickets/" + ticketId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(ticketId));

        mockMvc.perform(get("/api/tickets/" + ticketId + "/messages")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/tickets/" + ticketId + "/attachments")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/ai/tickets/" + ticketId + "/summary")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
    }
}
