package com.adpulse;
import jakarta.persistence.*;
@Entity @Table(name = "advertisers")
public class Advertiser {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
  @Column(nullable = false) public String name;
  @Column(nullable = false) public String owner;
}
