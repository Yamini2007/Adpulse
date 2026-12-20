package com.adpulse;

import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice
public class ApiErrors {
  @ExceptionHandler(MethodArgumentNotValidException.class)
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  Map<String, Object> validation(MethodArgumentNotValidException e) {
    var fields = new LinkedHashMap<String, String>();
    for (var err : e.getBindingResult().getFieldErrors()) {
      fields.putIfAbsent(err.getField(), err.getDefaultMessage());
    }
    return Map.of("detail", "Validation failed", "errors", fields);
  }

  @ExceptionHandler(ResponseStatusException.class)
  ResponseEntity<Map<String, String>> status(ResponseStatusException e) {
    String reason = e.getReason() != null ? e.getReason() : e.getStatusCode().toString();
    return ResponseEntity.status(e.getStatusCode()).body(Map.of("detail", reason));
  }

  @ExceptionHandler(DataIntegrityViolationException.class)
  @ResponseStatus(HttpStatus.CONFLICT)
  Map<String, String> conflict(DataIntegrityViolationException e) {
    return Map.of("detail", "Already exists or still in use");
  }

  @ExceptionHandler(RestClientResponseException.class)
  ResponseEntity<Map<String, String>> analyticsHttp(RestClientResponseException e) {
    int code = e.getStatusCode().value();
    if (code == 400 || code == 404 || code == 503) {
      return ResponseEntity.status(code).body(Map.of("detail", e.getStatusText()));
    }
    return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
        .body(Map.of("detail", "Analytics service returned error " + code));
  }

  @ExceptionHandler(RestClientException.class)
  @ResponseStatus(HttpStatus.BAD_GATEWAY)
  Map<String, String> analytics(RestClientException e) {
    return Map.of("detail", "Analytics service request failed");
  }
}
