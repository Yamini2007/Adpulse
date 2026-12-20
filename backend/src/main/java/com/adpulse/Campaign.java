package com.adpulse;

import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(
    name = "campaigns",
    uniqueConstraints = @UniqueConstraint(columnNames = {"advertiser_id", "name"}),
    indexes = @Index(columnList = "advertiser_id"))
public class Campaign {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
  @Column(name = "external_id", unique = true, nullable = false, length = 120) public String externalId;
  @Column(nullable = false, length = 120) public String name;
  @Column(nullable = false) public String region;
  @Column(nullable = false) public String status;
  @Column(nullable = false) public BigDecimal budget;
  @ManyToOne(optional = false) public Advertiser advertiser;
}
