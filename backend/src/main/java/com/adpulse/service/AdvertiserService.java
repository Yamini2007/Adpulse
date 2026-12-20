package com.adpulse.service;

import com.adpulse.Advertiser;
import com.adpulse.AdvertiserRepository;
import com.adpulse.dto.AdvertiserDtos.AdvertiserRequest;
import com.adpulse.dto.AdvertiserDtos.AdvertiserResponse;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AdvertiserService {
  private final AdvertiserRepository repo;

  public AdvertiserService(AdvertiserRepository repo) {
    this.repo = repo;
  }

  public List<AdvertiserResponse> list(String owner) {
    return repo.findByOwner(owner).stream().map(AdvertiserResponse::from).toList();
  }

  public Advertiser findOwned(Long id, String owner) {
    return repo.findByIdAndOwner(id, owner)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Advertiser not found"));
  }

  @Transactional
  public AdvertiserResponse create(AdvertiserRequest req, String owner) {
    var a = new Advertiser();
    a.owner = owner;
    a.name = req.name().trim();
    return AdvertiserResponse.from(repo.save(a));
  }

  @Transactional
  public AdvertiserResponse update(Long id, AdvertiserRequest req, String owner) {
    var a = findOwned(id, owner);
    a.name = req.name().trim();
    return AdvertiserResponse.from(repo.save(a));
  }

  @Transactional
  public void delete(Long id, String owner) {
    repo.delete(findOwned(id, owner));
  }
}
