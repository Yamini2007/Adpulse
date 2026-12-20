package com.adpulse.service;

import com.adpulse.Advertiser;
import com.adpulse.AdvertiserRepository;
import com.adpulse.Campaign;
import com.adpulse.CampaignRepository;
import com.fasterxml.jackson.databind.JsonNode;
import java.math.BigDecimal;
import java.net.http.HttpClient;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AnalyticsService {
  private record SampleSpec(String name, String region, BigDecimal budget) {}

  private static final List<SampleSpec> SAMPLE_CAMPAIGNS = List.of(
      new SampleSpec("DEMO Normal", "South", new BigDecimal("5000.00")),
      new SampleSpec("DEMO High CPC", "North", new BigDecimal("5000.00")),
      new SampleSpec("DEMO Low Impressions", "West", new BigDecimal("4000.00")),
      new SampleSpec("DEMO Falling ROAS", "East", new BigDecimal("6000.00")),
      new SampleSpec("DEMO High Spend", "South", new BigDecimal("5500.00")));

  private final RestClient python;
  private final CampaignRepository campaigns;
  private final AdvertiserRepository advertisers;

  public AnalyticsService(
      CampaignRepository campaigns,
      AdvertiserRepository advertisers,
      @Value("${app.analytics-url}") String url,
      @Value("${app.analytics-secret:}") String secret) {
    this.campaigns = campaigns;
    this.advertisers = advertisers;
    // HTTP/1.1 JDK client: avoids HTTP/2 upgrade issues with uvicorn while supporting PATCH
    var httpClient = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build();
    var builder = RestClient.builder().baseUrl(url).requestFactory(new JdkClientHttpRequestFactory(httpClient));
    if (secret != null && !secret.isBlank()) {
      builder.defaultHeader("X-Internal-Secret", secret);
    }
    this.python = builder.build();
  }

  private List<String> ownedExternalIds(String owner) {
    return campaigns.findByAdvertiserOwner(owner).stream().map(c -> c.externalId).toList();
  }

  public JsonNode dashboard(String owner, String start, String end, String region) {
    var scope = new HashMap<String, Object>();
    scope.put("external_ids", ownedExternalIds(owner));
    scope.put("start", start);
    scope.put("end", end);
    scope.put("region", region);
    return python.post().uri("/api/v1/dashboard/query")
        .contentType(MediaType.APPLICATION_JSON)
        .body(scope)
        .retrieve()
        .body(JsonNode.class);
  }

  public JsonNode campaignAnalytics(String owner, Long campaignId, String start, String end) {
    var campaign = campaigns.findByIdAndAdvertiserOwner(campaignId, owner)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Campaign not found"));
    var scope = new HashMap<String, Object>();
    scope.put("external_ids", List.of(campaign.externalId));
    scope.put("start", start);
    scope.put("end", end);
    return python.post().uri("/api/v1/dashboard/query")
        .contentType(MediaType.APPLICATION_JSON)
        .body(scope)
        .retrieve()
        .body(JsonNode.class);
  }

  @Transactional
  public JsonNode loadSampleData(String owner) {
    Advertiser adv = advertisers.findByNameAndOwner("AdPulse Sample", owner).orElseGet(() -> {
      var created = new Advertiser();
      created.owner = owner;
      created.name = "AdPulse Sample";
      return advertisers.save(created);
    });

    var specs = new ArrayList<Map<String, String>>();
    for (var s : SAMPLE_CAMPAIGNS) {
      Campaign camp = campaigns.findByAdvertiserIdAndName(adv.id, s.name()).orElseGet(() -> {
        var created = new Campaign();
        created.advertiser = adv;
        created.name = s.name();
        created.region = s.region();
        created.status = "ACTIVE";
        created.budget = s.budget();
        created.externalId = "cmp-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        return campaigns.save(created);
      });
      specs.add(Map.of(
          "name", camp.name,
          "external_id", camp.externalId,
          "region", camp.region));
    }

    return python.post().uri("/api/v1/demo")
        .contentType(MediaType.APPLICATION_JSON)
        .body(Map.of("campaigns", specs))
        .retrieve()
        .body(JsonNode.class);
  }

  @Transactional
  public JsonNode syncGoogleAds(String owner) {
    Advertiser adv = advertisers.findByNameAndOwner("AdPulse Google Ads", owner).orElseGet(() -> {
      var created = new Advertiser();
      created.owner = owner;
      created.name = "AdPulse Google Ads";
      return advertisers.save(created);
    });

    Campaign camp = campaigns.findByAdvertiserIdAndName(adv.id, "MOCK Search").orElseGet(() -> {
      var created = new Campaign();
      created.advertiser = adv;
      created.name = "MOCK Search";
      created.region = "South";
      created.status = "ACTIVE";
      created.budget = new BigDecimal("5000.00");
      created.externalId = "cmp-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
      return campaigns.save(created);
    });

    return python.post().uri("/api/v1/sync/google-ads")
        .contentType(MediaType.APPLICATION_JSON)
        .body(Map.of("external_id", camp.externalId, "campaign", camp.name, "region", camp.region))
        .retrieve()
        .body(JsonNode.class);
  }

  public JsonNode listAlerts(String owner, String campaign, String severity, String status, String start, String end) {
    var body = new HashMap<String, Object>();
    body.put("external_ids", ownedExternalIds(owner));
    if (campaign != null && !campaign.isBlank()) body.put("campaign", campaign);
    if (severity != null && !severity.isBlank()) body.put("severity", severity);
    if (status != null && !status.isBlank()) body.put("status", status);
    if (start != null && !start.isBlank()) body.put("start", start);
    if (end != null && !end.isBlank()) body.put("end", end);
    return python.post().uri("/api/v1/alerts/query")
        .contentType(MediaType.APPLICATION_JSON)
        .body(body)
        .retrieve()
        .body(JsonNode.class);
  }

  public JsonNode markAlertRead(String owner, Long alertId) {
    return python.patch().uri("/api/v1/alerts/{id}/read", alertId)
        .contentType(MediaType.APPLICATION_JSON)
        .body(Map.of("external_ids", ownedExternalIds(owner)))
        .retrieve()
        .body(JsonNode.class);
  }

  public JsonNode resolveAlert(String owner, Long alertId) {
    return python.patch().uri("/api/v1/alerts/{id}/resolve", alertId)
        .contentType(MediaType.APPLICATION_JSON)
        .body(Map.of("external_ids", ownedExternalIds(owner)))
        .retrieve()
        .body(JsonNode.class);
  }

  public JsonNode listRecommendations(String owner, String status, String severity) {
    var body = new HashMap<String, Object>();
    body.put("external_ids", ownedExternalIds(owner));
    if (status != null && !status.isBlank()) body.put("status", status);
    if (severity != null && !severity.isBlank()) body.put("severity", severity);
    return python.post().uri("/api/v1/recommendations/query")
        .contentType(MediaType.APPLICATION_JSON)
        .body(body)
        .retrieve()
        .body(JsonNode.class);
  }

  public JsonNode integrationStatus() {
    return python.get().uri("/api/v1/integration/status").retrieve().body(JsonNode.class);
  }

  public JsonNode ingestions(int limit, int offset) {
    return python.get().uri("/api/v1/ingestions?limit={limit}&offset={offset}", limit, offset)
        .retrieve()
        .body(JsonNode.class);
  }

  public JsonNode getThresholds() {
    return python.get().uri("/api/v1/config/thresholds").retrieve().body(JsonNode.class);
  }

  public JsonNode updateThresholds(JsonNode patch) {
    return python.put().uri("/api/v1/config/thresholds")
        .contentType(MediaType.APPLICATION_JSON)
        .body(patch)
        .retrieve()
        .body(JsonNode.class);
  }
}
