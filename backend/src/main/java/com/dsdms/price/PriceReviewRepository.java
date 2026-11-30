package com.dsdms.price;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;

public interface PriceReviewRepository extends JpaRepository<PriceReview, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from PriceReview r where r.closedAt is null")
    Optional<PriceReview> findOpenForUpdate();

    @Query("select r from PriceReview r where r.closedAt is null")
    Optional<PriceReview> findOpen();
}
