package com.adpulse;

import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CampaignRepository extends JpaRepository<Campaign, Long> {
  List<Campaign> findByAdvertiserOwner(String owner);
  Optional<Campaign> findByIdAndAdvertiserOwner(Long id, String owner);
  Optional<Campaign> findByAdvertiserIdAndName(Long advertiserId, String name);
}
