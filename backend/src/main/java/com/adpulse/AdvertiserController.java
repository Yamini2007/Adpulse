package com.adpulse;

import com.adpulse.dto.AdvertiserDtos.AdvertiserRequest;
import com.adpulse.dto.AdvertiserDtos.AdvertiserResponse;
import com.adpulse.service.AdvertiserService;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/advertisers")
public class AdvertiserController {
  private final AdvertiserService service;

  public AdvertiserController(AdvertiserService service) {
    this.service = service;
  }

  @GetMapping
  public List<AdvertiserResponse> list(Principal p) {
    return service.list(p.getName());
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public AdvertiserResponse create(@Valid @RequestBody AdvertiserRequest req, Principal p) {
    return service.create(req, p.getName());
  }

  @PutMapping("/{id}")
  public AdvertiserResponse update(@PathVariable Long id, @Valid @RequestBody AdvertiserRequest req, Principal p) {
    return service.update(id, req, p.getName());
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void delete(@PathVariable Long id, Principal p) {
    service.delete(id, p.getName());
  }
}
