package com.adpulse.dto;

import com.adpulse.Campaign;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;

public final class CampaignDtos {
  public record CampaignRequest(
      @NotBlank @Size(max = 120) String name,
      @NotBlank @Size(max = 255) String region,
      @NotNull @Pattern(regexp = "ACTIVE|PAUSED|ENDED") String status,
      @NotNull @PositiveOrZero BigDecimal budget,
      @NotNull Long advertiserId,
      @Size(max = 120) String externalId) {}

  public record CampaignResponse(
      Long id,
      String externalId,
      String name,
      String region,
      String status,
      BigDecimal budget,
      Long advertiserId,
      String advertiserName) {
    public static CampaignResponse from(Campaign c) {
      return new CampaignResponse(
          c.id,
          c.externalId,
          c.name,
          c.region,
          c.status,
          c.budget,
          c.advertiser.id,
          c.advertiser.name);
    }
  }
}
