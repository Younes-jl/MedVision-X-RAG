package com.medvision.exam.repository;

import com.medvision.exam.entity.MedicalImage;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MedicalImageRepository extends JpaRepository<MedicalImage, Long> {

    List<MedicalImage> findByExamIdOrderByUploadedAtDescIdDesc(Long examId);
}
