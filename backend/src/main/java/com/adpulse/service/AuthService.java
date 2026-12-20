package com.adpulse.service;

import com.adpulse.User;
import com.adpulse.UserRepository;
import com.adpulse.dto.AuthDtos.CredentialsRequest;
import com.adpulse.dto.AuthDtos.TokenResponse;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {
  private final UserRepository users;
  private final BCryptPasswordEncoder passwords;
  private final JwtEncoder jwt;

  public AuthService(UserRepository users, BCryptPasswordEncoder passwords, JwtEncoder jwt) {
    this.users = users;
    this.passwords = passwords;
    this.jwt = jwt;
  }

  @Transactional
  public void register(CredentialsRequest req) {
    var user = new User();
    user.email = req.email().trim().toLowerCase();
    user.passwordHash = passwords.encode(req.password());
    users.save(user);
  }

  public TokenResponse login(CredentialsRequest req) {
    var user = users.findByEmail(req.email().trim().toLowerCase())
        .filter(u -> passwords.matches(req.password(), u.passwordHash))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Wrong email or password"));
    var claims = JwtClaimsSet.builder()
        .subject(user.email)
        .expiresAt(Instant.now().plusSeconds(3600))
        .build();
    var header = JwsHeader.with(MacAlgorithm.HS256).build();
    String token = jwt.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    return new TokenResponse(token);
  }
}
