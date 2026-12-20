package com.adpulse;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.client.WireMock;
import com.github.tomakehurst.wiremock.core.WireMockConfiguration;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:adpulse_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
    "spring.datasource.username=sa",
    "spring.datasource.password=",
    "app.jwt-secret=test-only-secret-that-is-32-chars-long",
    "app.analytics-secret=internal-test-secret"
})
@AutoConfigureMockMvc
class ApiTest {
  static final WireMockServer wireMock = new WireMockServer(WireMockConfiguration.options().dynamicPort());
  static final ObjectMapper mapper = new ObjectMapper();

  static {
    wireMock.start();
  }

  @DynamicPropertySource
  static void props(DynamicPropertyRegistry r) {
    r.add("app.analytics-url", wireMock::baseUrl);
  }

  @AfterAll
  static void stopWireMock() {
    wireMock.stop();
  }

  @BeforeEach
  void resetWireMock() {
    wireMock.resetAll();
  }

  @Autowired MockMvc mvc;

  private String registerAndLogin(String email) throws Exception {
    var creds = "{\"email\":\"" + email + "\",\"password\":\"password123\"}";
    mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON).content(creds))
        .andExpect(status().isCreated());
    var body = mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content(creds))
        .andExpect(status().isOk())
        .andReturn().getResponse().getContentAsString();
    return "Bearer " + mapper.readTree(body).get("token").asText();
  }

  private long createAdvertiser(String auth, String name) throws Exception {
    var adv = mvc.perform(post("/api/v1/advertisers").header("Authorization", auth)
            .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"" + name + "\"}"))
        .andExpect(status().isCreated())
        .andReturn().getResponse().getContentAsString();
    return mapper.readTree(adv).get("id").asLong();
  }

  @Test
  void jwtProtectionAndValidationAndCrud() throws Exception {
    mvc.perform(get("/api/v1/campaigns")).andExpect(status().isUnauthorized());
    mvc.perform(get("/api/v1/alerts")).andExpect(status().isUnauthorized());

    String auth = registerAndLogin("crud@example.com");
    long advId = createAdvertiser(auth, "Acme");

    mvc.perform(put("/api/v1/advertisers/" + advId).header("Authorization", auth)
            .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Acme Updated\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.name").value("Acme Updated"));

    var campaignJson = "{\"name\":\"Spring Search\",\"region\":\"North\",\"status\":\"ACTIVE\",\"budget\":100,\"advertiserId\":" + advId + "}";
    var created = mvc.perform(post("/api/v1/campaigns").header("Authorization", auth)
            .contentType(MediaType.APPLICATION_JSON).content(campaignJson))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.externalId").isNotEmpty())
        .andExpect(jsonPath("$.advertiserName").value("Acme Updated"))
        .andReturn().getResponse().getContentAsString();
    long campId = mapper.readTree(created).get("id").asLong();

    mvc.perform(get("/api/v1/campaigns?region=north").header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].name").value("Spring Search"));

    mvc.perform(put("/api/v1/campaigns/" + campId).header("Authorization", auth)
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"name\":\"Spring Search 2\",\"region\":\"South\",\"status\":\"PAUSED\",\"budget\":250,\"advertiserId\":" + advId + "}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("PAUSED"));

    // Duplicate name under same advertiser -> 409
    mvc.perform(post("/api/v1/campaigns").header("Authorization", auth)
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"name\":\"Spring Search 2\",\"region\":\"South\",\"status\":\"ACTIVE\",\"budget\":100,\"advertiserId\":" + advId + "}"))
        .andExpect(status().isConflict());

    // Validation error -> 400
    mvc.perform(post("/api/v1/campaigns").header("Authorization", auth)
            .contentType(MediaType.APPLICATION_JSON).content("{}"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors.name").exists());

    mvc.perform(delete("/api/v1/campaigns/" + campId).header("Authorization", auth))
        .andExpect(status().isNoContent());
    mvc.perform(delete("/api/v1/advertisers/" + advId).header("Authorization", auth))
        .andExpect(status().isNoContent());
  }

  @Test
  void ownershipIsolationAndSharedCampaignNamesAcrossUsers() throws Exception {
    String authA = registerAndLogin("usera@example.com");
    String authB = registerAndLogin("userb@example.com");

    long advA = createAdvertiser(authA, "Brand A");
    long advB = createAdvertiser(authB, "Brand B");

    // Both users can create a campaign with the same name
    var campA = mvc.perform(post("/api/v1/campaigns").header("Authorization", authA)
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"name\":\"Holiday Promo\",\"region\":\"North\",\"status\":\"ACTIVE\",\"budget\":500,\"advertiserId\":" + advA + "}"))
        .andExpect(status().isCreated())
        .andReturn().getResponse().getContentAsString();
    long campAId = mapper.readTree(campA).get("id").asLong();

    mvc.perform(post("/api/v1/campaigns").header("Authorization", authB)
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"name\":\"Holiday Promo\",\"region\":\"North\",\"status\":\"ACTIVE\",\"budget\":500,\"advertiserId\":" + advB + "}"))
        .andExpect(status().isCreated());

    // User B cannot access or modify User A's advertiser or campaign
    mvc.perform(get("/api/v1/campaigns/" + campAId).header("Authorization", authB))
        .andExpect(status().isNotFound());
    mvc.perform(delete("/api/v1/campaigns/" + campAId).header("Authorization", authB))
        .andExpect(status().isNotFound());
    mvc.perform(delete("/api/v1/advertisers/" + advA).header("Authorization", authB))
        .andExpect(status().isNotFound());
    mvc.perform(post("/api/v1/campaigns").header("Authorization", authB)
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"name\":\"Hijack\",\"region\":\"North\",\"status\":\"ACTIVE\",\"budget\":10,\"advertiserId\":" + advA + "}"))
        .andExpect(status().isNotFound());
  }

  @Test
  void pythonAnalyticsAndAlertsProxyWithInternalSecret() throws Exception {
    String auth = registerAndLogin("wiremock@example.com");

    wireMock.stubFor(WireMock.post(WireMock.urlEqualTo("/api/v1/demo"))
        .withHeader("X-Internal-Secret", WireMock.equalTo("internal-test-secret"))
        .willReturn(WireMock.okJson("{\"processed\":150}")));

    wireMock.stubFor(WireMock.post(WireMock.urlEqualTo("/api/v1/dashboard/query"))
        .withHeader("X-Internal-Secret", WireMock.equalTo("internal-test-secret"))
        .willReturn(WireMock.okJson("{\"totals\":{\"impressions\":1000,\"clicks\":50,\"conversions\":5,\"cost\":100,\"revenue\":400},\"campaigns\":{},\"regions\":{},\"daily\":{},\"alerts\":[]}")));

    wireMock.stubFor(WireMock.post(WireMock.urlEqualTo("/api/v1/alerts/query"))
        .withHeader("X-Internal-Secret", WireMock.equalTo("internal-test-secret"))
        .willReturn(WireMock.okJson("[{\"id\":1,\"campaign\":\"DEMO High CPC\",\"metric\":\"cpc\",\"severity\":\"HIGH\",\"status\":\"NEW\"}]")));

    wireMock.stubFor(WireMock.patch(WireMock.urlEqualTo("/api/v1/alerts/1/read"))
        .withHeader("X-Internal-Secret", WireMock.equalTo("internal-test-secret"))
        .willReturn(WireMock.okJson("{\"id\":1,\"status\":\"READ\"}")));

    wireMock.stubFor(WireMock.patch(WireMock.urlEqualTo("/api/v1/alerts/1/resolve"))
        .withHeader("X-Internal-Secret", WireMock.equalTo("internal-test-secret"))
        .willReturn(WireMock.okJson("{\"id\":1,\"status\":\"RESOLVED\"}")));

    wireMock.stubFor(WireMock.get(WireMock.urlEqualTo("/api/v1/integration/status"))
        .withHeader("X-Internal-Secret", WireMock.equalTo("internal-test-secret"))
        .willReturn(WireMock.okJson("{\"mode\":\"mock\",\"configured\":true,\"missing_settings\":[],\"live_verified\":false,\"mongo_enabled\":true}")));

    mvc.perform(post("/api/v1/analytics/demo").header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.processed").value(150));

    mvc.perform(get("/api/v1/analytics").header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totals.impressions").value(1000));

    mvc.perform(get("/api/v1/alerts").header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].status").value("NEW"));

    mvc.perform(patch("/api/v1/alerts/1/read").header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("READ"));

    mvc.perform(patch("/api/v1/alerts/1/resolve").header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("RESOLVED"));

    mvc.perform(get("/api/v1/analytics/integration").header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.mode").value("mock"));

    // OpenAPI spec is exposed
    mvc.perform(get("/v3/api-docs")).andExpect(status().isOk());
  }
}
