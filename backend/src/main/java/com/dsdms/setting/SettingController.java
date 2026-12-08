package com.dsdms.setting;

import com.dsdms.setting.dto.ToleranceRequest;
import com.dsdms.setting.dto.ToleranceResponse;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/settings")
public class SettingController {

    private final SettingService service;

    public SettingController(SettingService service) {
        this.service = service;
    }

    @GetMapping("/oversell-tolerance")
    public ToleranceResponse oversellTolerance() {
        return service.oversellToleranceResponse();
    }

    @PutMapping("/oversell-tolerance")
    @PreAuthorize("hasRole('MANAGEMENT')")
    public ToleranceResponse setOversellTolerance(@Valid @RequestBody ToleranceRequest request) {
        return service.setOversellTolerance(request);
    }
}
