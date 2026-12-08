package com.dsdms.customer;

import com.dsdms.audit.AuditService;
import com.dsdms.common.ApiException;
import com.dsdms.common.PageResponse;
import com.dsdms.common.Paging;
import com.dsdms.common.Strings;
import com.dsdms.common.Versions;
import com.dsdms.customer.dto.AddressRequest;
import com.dsdms.customer.dto.AddressResponse;
import com.dsdms.customer.dto.CustomerRequest;
import com.dsdms.customer.dto.CustomerResponse;
import com.dsdms.customer.dto.CustomerSummary;
import com.dsdms.customer.dto.PriceAdjustmentRequest;
import com.dsdms.customer.dto.QuoteResponse;
import com.dsdms.price.BasePrice;
import com.dsdms.price.PriceService;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;

/** Customers, their delivery addresses, the Management-only price adjustment (D29) and the price quote. */
@Service
public class CustomerService {

    private static final String CUSTOMER = "CUSTOMER";
    private static final String ADDRESS = "CUSTOMER_ADDRESS";

    private final CustomerRepository customers;
    private final CustomerAddressRepository addresses;
    private final PriceService prices;
    private final AuditService audit;

    public CustomerService(CustomerRepository customers, CustomerAddressRepository addresses, PriceService prices,
            AuditService audit) {
        this.customers = customers;
        this.addresses = addresses;
        this.prices = prices;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public PageResponse<CustomerSummary> list(String q, Boolean active, PaymentTerm term, int page, int size) {
        PageRequest pageable = Paging.request(page, size,
                Sort.by(Sort.Order.asc("name").ignoreCase(), Sort.Order.asc("id")));
        return PageResponse.of(customers.search(Strings.likePattern(q), active, term, pageable), CustomerSummary::of);
    }

    @Transactional(readOnly = true)
    public CustomerResponse get(long id) {
        return response(find(id));
    }

    @Transactional
    public CustomerResponse create(CustomerRequest req) {
        checkTerm(req);
        if (req.addresses() == null || req.addresses().isEmpty()) {
            throw ApiException.validation("A customer needs at least one delivery address.");
        }
        Customer c = new Customer("C-%05d".formatted(customers.nextCodeNumber()));
        apply(c, req);
        customers.saveAndFlush(c);
        audit.record(CUSTOMER, c.getId(), "CREATE", null, snapshot(c));
        for (AddressRequest a : req.addresses()) {
            CustomerAddress address = new CustomerAddress(c.getId());
            apply(address, a);
            addresses.saveAndFlush(address);
            audit.record(ADDRESS, address.getId(), "CREATE", null, snapshot(address));
        }
        return response(c);
    }

    @Transactional
    public CustomerResponse update(long id, CustomerRequest req) {
        Customer c = find(id);
        Versions.check(req.version(), c.getVersion(), "record");
        checkTerm(req);
        Map<String, Object> before = snapshot(c);
        apply(c, req);
        if (req.active() != null) {
            c.setActive(req.active());
        }
        customers.saveAndFlush(c);
        audit.record(CUSTOMER, c.getId(), "UPDATE", before, snapshot(c));
        return response(c);
    }

    @Transactional
    public CustomerResponse setAdjustment(long id, PriceAdjustmentRequest req) {
        Customer c = find(id);
        Versions.check(req.version(), c.getVersion(), "record");
        Map<String, Object> before = Map.of("priceAdjustment", c.getPriceAdjustment());
        c.setPriceAdjustment(req.priceAdjustment().setScale(4));
        customers.saveAndFlush(c);
        audit.record(CUSTOMER, c.getId(), "ADJUSTMENT", before, Map.of("priceAdjustment", c.getPriceAdjustment()));
        return response(c);
    }

    @Transactional
    public AddressResponse addAddress(long customerId, AddressRequest req) {
        Customer c = find(customerId);
        CustomerAddress address = new CustomerAddress(c.getId());
        apply(address, req);
        addresses.saveAndFlush(address);
        audit.record(ADDRESS, address.getId(), "CREATE", null, snapshot(address));
        return AddressResponse.of(address);
    }

    @Transactional
    public AddressResponse updateAddress(long customerId, long addressId, AddressRequest req) {
        find(customerId);
        CustomerAddress address = addresses.findById(addressId)
                .filter(a -> a.getCustomerId().equals(customerId))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "ADDRESS_NOT_FOUND",
                        "Address not found."));
        Versions.check(req.version(), address.getVersion(), "record");
        Map<String, Object> before = snapshot(address);
        apply(address, req);
        if (req.active() != null) {
            address.setActive(req.active());
        }
        addresses.saveAndFlush(address);
        audit.record(ADDRESS, address.getId(), "UPDATE", before, snapshot(address));
        return AddressResponse.of(address);
    }

    /** For orders: the customer must exist and be active. */
    @Transactional(readOnly = true)
    public Customer requireActive(long id) {
        Customer c = find(id);
        if (!c.isActive()) {
            throw new ApiException(HttpStatus.CONFLICT, "CUSTOMER_INACTIVE", "This customer is inactive.");
        }
        return c;
    }

    /** For orders: the address must be an active address of this customer. */
    @Transactional(readOnly = true)
    public CustomerAddress requireActiveAddress(long customerId, long addressId) {
        return addresses.findById(addressId)
                .filter(a -> a.getCustomerId().equals(customerId) && a.isActive())
                .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "ADDRESS_MISMATCH",
                        "The delivery address is not an active address of this customer."));
    }

    @Transactional(readOnly = true)
    public QuoteResponse quote(long customerId) {
        Customer c = find(customerId);
        BasePrice price = prices.requireCurrent();
        BigDecimal adjustment = c.getPriceAdjustment().setScale(4);
        return new QuoteResponse(price.getId(), price.getEffectiveFrom(), price.getBasePrice().setScale(4),
                adjustment, price.getBasePrice().add(adjustment).setScale(4));
    }

    private Customer find(long id) {
        return customers.findById(id).orElseThrow(
                () -> new ApiException(HttpStatus.NOT_FOUND, "CUSTOMER_NOT_FOUND", "Customer not found."));
    }

    private CustomerResponse response(Customer c) {
        return CustomerResponse.of(c, addresses.findByCustomerIdOrderByActiveDescIdAsc(c.getId()));
    }

    private static void checkTerm(CustomerRequest req) {
        boolean postpaid = req.defaultPaymentTerm() == PaymentTerm.POSTPAID;
        if (postpaid != (req.defaultPostpaidDays() != null)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "POSTPAID_DAYS_REQUIRED",
                    "Postpaid customers need payment days (1 to 365); other terms must not have them.");
        }
        if (postpaid && (req.defaultPostpaidDays() < 1 || req.defaultPostpaidDays() > 365)) {
            throw ApiException.validation("Postpaid days must be between 1 and 365.");
        }
    }

    private static void apply(Customer c, CustomerRequest req) {
        c.setName(req.name().trim());
        c.setContactPerson(Strings.blankToNull(req.contactPerson()));
        c.setPhone(Strings.blankToNull(req.phone()));
        c.setEmail(Strings.blankToNull(req.email()));
        c.setOfficeAddress(Strings.blankToNull(req.officeAddress()));
        c.setTaxId(Strings.blankToNull(req.taxId()));
        c.setDefaultPaymentTerm(req.defaultPaymentTerm());
        c.setDefaultPostpaidDays(req.defaultPostpaidDays());
        c.setNotes(Strings.blankToNull(req.notes()));
    }

    private static void apply(CustomerAddress a, AddressRequest req) {
        a.setLabel(req.label().trim());
        a.setAddress(req.address().trim());
        a.setContactPerson(Strings.blankToNull(req.contactPerson()));
        a.setPhone(Strings.blankToNull(req.phone()));
    }

    private static Map<String, Object> snapshot(Customer c) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("code", c.getCode());
        m.put("name", c.getName());
        m.put("contactPerson", c.getContactPerson());
        m.put("phone", c.getPhone());
        m.put("email", c.getEmail());
        m.put("officeAddress", c.getOfficeAddress());
        m.put("taxId", c.getTaxId());
        m.put("defaultPaymentTerm", c.getDefaultPaymentTerm());
        m.put("defaultPostpaidDays", c.getDefaultPostpaidDays());
        m.put("priceAdjustment", c.getPriceAdjustment());
        m.put("active", c.isActive());
        m.put("notes", c.getNotes());
        return m;
    }

    private static Map<String, Object> snapshot(CustomerAddress a) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("customerId", a.getCustomerId());
        m.put("label", a.getLabel());
        m.put("address", a.getAddress());
        m.put("contactPerson", a.getContactPerson());
        m.put("phone", a.getPhone());
        m.put("active", a.isActive());
        return m;
    }
}
