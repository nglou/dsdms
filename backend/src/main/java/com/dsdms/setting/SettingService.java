package com.dsdms.setting;

import com.dsdms.audit.AuditService;
import com.dsdms.common.ApiException;
import com.dsdms.setting.dto.ToleranceRequest;
import com.dsdms.setting.dto.ToleranceResponse;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;

@Service
public class SettingService {

    static final String TOLERANCE_KEY = "oversell_tolerance_litres";
    private static final String ENTITY = "APP_SETTING";
    /** audit_log.entity_id is a bigint and settings are keyed by name, so every setting row audits under 1. */
    private static final long AUDIT_ID = 1L;

    private final AppSettingRepository settings;
    private final AuditService audit;

    public SettingService(AppSettingRepository settings, AuditService audit) {
        this.settings = settings;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public int oversellTolerance() {
        return Integer.parseInt(tolerance().getValue());
    }

    @Transactional(readOnly = true)
    public ToleranceResponse oversellToleranceResponse() {
        AppSetting s = tolerance();
        return new ToleranceResponse(Integer.parseInt(s.getValue()), s.getVersion());
    }

    @Transactional
    public ToleranceResponse setOversellTolerance(ToleranceRequest r) {
        AppSetting s = tolerance();
        if (s.getVersion() != r.version()) {
            throw new ApiException(HttpStatus.CONFLICT, "STALE_VERSION",
                    "This setting was changed by someone else. Reload and try again.");
        }
        Map<String, Object> before = Map.of("oversellToleranceLitres", Integer.parseInt(s.getValue()));
        s.setValue(Integer.toString(r.litres()));
        settings.saveAndFlush(s);
        audit.record(ENTITY, AUDIT_ID, "UPDATE", before, Map.of("oversellToleranceLitres", r.litres()));
        return new ToleranceResponse(r.litres(), s.getVersion());
    }

    private AppSetting tolerance() {
        return settings.findById(TOLERANCE_KEY).orElseThrow(
                () -> new IllegalStateException("Setting " + TOLERANCE_KEY + " is missing."));
    }
}
