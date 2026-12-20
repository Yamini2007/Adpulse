package com.adpulse;

import com.adpulse.dto.AuthDtos.CredentialsRequest;
import com.adpulse.dto.AuthDtos.TokenResponse;
import com.adpulse.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
  private final AuthService authService;

  public AuthController(AuthService authService) {
    this.authService = authService;
  }

  @PostMapping("/register")
  @ResponseStatus(HttpStatus.CREATED)
  public void register(@Valid @RequestBody CredentialsRequest req) {
    authService.register(req);
  }

  @PostMapping("/login")
  public TokenResponse login(@Valid @RequestBody CredentialsRequest req) {
    return authService.login(req);
  }
}
