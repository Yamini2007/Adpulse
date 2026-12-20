package com.adpulse.service;

import com.adpulse.AdvertiserRepository;
import com.adpulse.Campaign;
import com.adpulse.CampaignRepository;
import com.adpulse.dto.CampaignDtos.CampaignRequest;
import com.adpulse.dto.CampaignDtos.CampaignResponse;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CampaignService {
  private final CampaignRepository repo;
  private final AdvertiserRepository advertisers;

  public CampaignService(CampaignRepository repo, AdvertiserRepository advertisers) {
    this.repo = repo;
    this.advertisers = advertisers;
  }

  public List<CampaignResponse> list(String owner, Long advertiserId, String status, String region) {
    return repo.findByAdvertiserOwner(owner).stream()
        .filter(c -> advertiserId == null || c.advertiser.id.equals(advertiserId))
        .filter(c -> status == null || c.status.equalsIgnoreCase(status))
        .filter(c -> region == null || c.region.equalsIgnoreCase(region))
        .map(CampaignResponse::from)
        .toList();
  }

  public Campaign findOwned(Long id, String owner) {
    return repo.findByIdAndAdvertiserOwner(id, owner)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Campaign not found"));
  }

  public CampaignResponse get(Long id, String owner) {
    return CampaignResponse.from(findOwned(id, owner));
  }

  @Transactional
  public CampaignResponse create(CampaignRequest req, String owner) {
    return save(new Campaign(), req, owner);
  }

  @Transactional
  public CampaignResponse update(Long id, CampaignRequest req, String owner) {
    return save(findOwned(id, owner), req, owner);
  }

  @Transactional
  public void delete(Long id, String owner) {
    repo.delete(findOwned(id, owner));
  }

  private CampaignResponse save(Campaign c, CampaignRequest req, String owner) {
    c.advertiser = advertisers.findByIdAndOwner(req.advertiserId(), owner)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Advertiser not found"));
    c.name = req.name().trim();
    c.region = req.region().trim();
    c.status = req.status();
    c.budget = req.budget();
    if (req.externalId() != null && !req.externalId().isBlank()) {
      c.externalId = req.externalId().trim();
    } else if (c.externalId == null || c.externalId.isBlank()) {
      c.externalId = "cmp-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    }
    return CampaignResponse.from(repo.save(c));
  }
}
