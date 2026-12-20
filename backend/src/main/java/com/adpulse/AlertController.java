package com.adpulse;

import com.adpulse.service.AnalyticsService;
import com.fasterxml.jackson.databind.JsonNode;
import java.security.Principal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class AlertController {
  private final AnalyticsService analytics;

  public AlertController(AnalyticsService analytics) {
    this.analytics = analytics;
  }

  @GetMapping("/alerts")
  public JsonNode listAlerts(
      Principal p,
      @RequestParam(required = false) String campaign,
      @RequestParam(required = false) String severity,
      @RequestParam(required = false) String status,
      @RequestParam(required = false) String start,
      @RequestParam(required = false) String end) {
    return analytics.listAlerts(p.getName(), campaign, severity, status, start, end);
  }

  @PatchMapping("/alerts/{id}/read")
  public JsonNode markRead(Principal p, @PathVariable Long id) {
    return analytics.markAlertRead(p.getName(), id);
  }

  @PatchMapping("/alerts/{id}/resolve")
  public JsonNode resolve(Principal p, @PathVariable Long id) {
    return analytics.resolveAlert(p.getName(), id);
  }

  @GetMapping("/recommendations")
  public JsonNode listRecommendations(
      Principal p,
      @RequestParam(required = false) String status,
      @RequestParam(required = false) String severity) {
    return analytics.listRecommendations(p.getName(), status, severity);
  }
}
