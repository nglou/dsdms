package com.dsdms;

import com.dsdms.common.AppProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

@SpringBootApplication
@EnableConfigurationProperties(AppProperties.class)
public class DsdmsApplication {

    public static void main(String[] args) {
        SpringApplication.run(DsdmsApplication.class, args);
    }
}
