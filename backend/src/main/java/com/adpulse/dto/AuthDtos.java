package com.adpulse.dto;

import jakarta.validation.constraints.*;

public final class AuthDtos {
  public record CredentialsRequest(
      @NotBlank @Email String email,
      @NotNull @Size(min = 8, max = 64) String password) {}

  public record TokenResponse(String token) {}
}
