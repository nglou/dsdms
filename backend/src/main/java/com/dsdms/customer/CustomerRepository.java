package com.dsdms.customer;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CustomerRepository extends JpaRepository<Customer, Long> {

    /** {@code pattern} is a lower-case LIKE pattern using backslash as the escape character. */
    @Query("""
            select c from Customer c
            where (lower(c.code) like :pattern escape '\\' or lower(c.name) like :pattern escape '\\'
                   or lower(coalesce(c.contactPerson, '')) like :pattern escape '\\'
                   or lower(coalesce(c.phone, '')) like :pattern escape '\\')
              and (:active is null or c.active = :active)
              and (:term is null or c.defaultPaymentTerm = :term)
            """)
    Page<Customer> search(@Param("pattern") String pattern, @Param("active") Boolean active,
            @Param("term") PaymentTerm term, Pageable pageable);

    @Query(value = "select nextval('customer_code_seq')", nativeQuery = true)
    long nextCodeNumber();
}
