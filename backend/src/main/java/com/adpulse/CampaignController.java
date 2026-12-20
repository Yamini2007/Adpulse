package com.adpulse;

import com.adpulse.dto.CampaignDtos.CampaignRequest;
import com.adpulse.dto.CampaignDtos.CampaignResponse;
import com.adpulse.service.CampaignService;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/campaigns")
public class CampaignController {
  private final CampaignService service;

  public CampaignController(CampaignService service) {
    this.service = service;
  }

  @GetMapping
  public List<CampaignResponse> list(
      Principal p,
      @RequestParam(required = false) Long advertiserId,
      @RequestParam(required = false) String status,
      @RequestParam(required = false) String region) {
    return service.list(p.getName(), advertiserId, status, region);
  }

  @GetMapping("/{id}")
  public CampaignResponse get(@PathVariable Long id, Principal p) {
    return service.get(id, p.getName());
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public CampaignResponse create(@Valid @RequestBody CampaignRequest req, Principal p) {
    return service.create(req, p.getName());
  }

  @PutMapping("/{id}")
  public CampaignResponse update(@PathVariable Long id, @Valid @RequestBody CampaignRequest req, Principal p) {
    return service.update(id, req, p.getName());
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void delete(@PathVariable Long id, Principal p) {
    service.delete(id, p.getName());
  }
}
