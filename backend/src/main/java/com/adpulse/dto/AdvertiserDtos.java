package com.adpulse.dto;

import com.adpulse.Advertiser;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class AdvertiserDtos {
  public record AdvertiserRequest(@NotBlank @Size(max = 255) String name) {}

  public record AdvertiserResponse(Long id, String name) {
    public static AdvertiserResponse from(Advertiser a) {
      return new AdvertiserResponse(a.id, a.name);
    }
  }
}
