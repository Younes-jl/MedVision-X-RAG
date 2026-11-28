package com.medvision.analysis.repository;

import com.medvision.analysis.entity.AIModel;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface AIModelRepository extends JpaRepository<AIModel, Long> {

    Optional<AIModel> findByNameAndVersion(String name, String version);
}
