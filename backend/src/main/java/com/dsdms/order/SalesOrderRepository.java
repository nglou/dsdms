package com.dsdms.order;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Optional;

public interface SalesOrderRepository extends JpaRepository<SalesOrder, Long> {

    long countByOrderStatus(OrderStatus status);

    long countByCreatedByAndOrderStatusIn(Long createdBy, java.util.Collection<OrderStatus> statuses);

    /** Rows of {orderStatus, deliveryStatus, count} for orders created in [from, to). */
    @Query("select o.orderStatus, o.deliveryStatus, count(o) from SalesOrder o "
            + "where o.createdAt >= :from and o.createdAt < :to group by o.orderStatus, o.deliveryStatus")
    java.util.List<Object[]> countCreatedBetween(@Param("from") java.time.Instant from,
            @Param("to") java.time.Instant to);

    /** First lock of every order change: lock order is order row, then stock_level, then the open price review. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select o from SalesOrder o where o.id = :id")
    Optional<SalesOrder> findForUpdate(@Param("id") long id);

    /**
     * {@code pattern} is a lower-case LIKE pattern using backslash as the escape character. The four status
     * parameters express a stage filter (see {@code OrderService.list}); null means "no condition". The date
     * bounds are never null (PostgreSQL cannot type a null date parameter), the service passes wide ones.
     */
    @Query(value = """
            select o from SalesOrder o join Customer c on c.id = o.customerId
            where (:customerId is null or o.customerId = :customerId)
              and (:statusIs is null or o.orderStatus = :statusIs)
              and (:statusIsNot is null or o.orderStatus <> :statusIsNot)
              and (:deliveryIs is null or o.deliveryStatus = :deliveryIs)
              and (:deliveryIsNot is null or o.deliveryStatus is null or o.deliveryStatus <> :deliveryIsNot)
              and o.requestedDeliveryDate >= :from
              and o.requestedDeliveryDate <= :to
              and (lower(o.orderNo) like :pattern escape '\\' or lower(c.name) like :pattern escape '\\')
            """,
            countQuery = """
            select count(o) from SalesOrder o join Customer c on c.id = o.customerId
            where (:customerId is null or o.customerId = :customerId)
              and (:statusIs is null or o.orderStatus = :statusIs)
              and (:statusIsNot is null or o.orderStatus <> :statusIsNot)
              and (:deliveryIs is null or o.deliveryStatus = :deliveryIs)
              and (:deliveryIsNot is null or o.deliveryStatus is null or o.deliveryStatus <> :deliveryIsNot)
              and o.requestedDeliveryDate >= :from
              and o.requestedDeliveryDate <= :to
              and (lower(o.orderNo) like :pattern escape '\\' or lower(c.name) like :pattern escape '\\')
            """)
    Page<SalesOrder> search(@Param("customerId") Long customerId, @Param("statusIs") OrderStatus statusIs,
            @Param("statusIsNot") OrderStatus statusIsNot, @Param("deliveryIs") DeliveryStatus deliveryIs,
            @Param("deliveryIsNot") DeliveryStatus deliveryIsNot, @Param("from") LocalDate from,
            @Param("to") LocalDate to, @Param("pattern") String pattern, Pageable pageable);
}
