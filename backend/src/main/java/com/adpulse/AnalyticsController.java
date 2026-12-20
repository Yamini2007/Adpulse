package com.adpulse;

import com.adpulse.service.AnalyticsService;
import com.fasterxml.jackson.databind.JsonNode;
import java.security.Principal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/analytics")
public class AnalyticsController {
  private final AnalyticsService analytics;

  public AnalyticsController(AnalyticsService analytics) {
    this.analytics = analytics;
  }

  @GetMapping
  public JsonNode dashboard(
      Principal p,
      @RequestParam(required = false) String start,
      @RequestParam(required = false) String end,
      @RequestParam(required = false) String region) {
    return analytics.dashboard(p.getName(), start, end, region);
  }

  @GetMapping("/campaigns/{id}")
  public JsonNode campaignAnalytics(
      Principal p,
      @PathVariable Long id,
      @RequestParam(required = false) String start,
      @RequestParam(required = false) String end) {
    return analytics.campaignAnalytics(p.getName(), id, start, end);
  }

  @PostMapping("/demo")
  public JsonNode demo(Principal p) {
    return analytics.loadSampleData(p.getName());
  }

  @PostMapping("/sync")
  public JsonNode sync(Principal p) {
    return analytics.syncGoogleAds(p.getName());
  }

  @GetMapping("/integration")
  public JsonNode integration() {
    return analytics.integrationStatus();
  }

  @GetMapping("/ingestions")
  public JsonNode ingestions(
      @RequestParam(defaultValue = "20") int limit,
      @RequestParam(defaultValue = "0") int offset) {
    return analytics.ingestions(limit, offset);
  }

  @GetMapping("/thresholds")
  public JsonNode getThresholds() {
    return analytics.getThresholds();
  }

  @PutMapping("/thresholds")
  public JsonNode updateThresholds(@RequestBody JsonNode patch) {
    return analytics.updateThresholds(patch);
  }
}
