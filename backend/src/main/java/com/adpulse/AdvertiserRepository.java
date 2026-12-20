package com.adpulse;

import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AdvertiserRepository extends JpaRepository<Advertiser, Long> {
  List<Advertiser> findByOwner(String owner);
  Optional<Advertiser> findByIdAndOwner(Long id, String owner);
  Optional<Advertiser> findByNameAndOwner(String name, String owner);
}
