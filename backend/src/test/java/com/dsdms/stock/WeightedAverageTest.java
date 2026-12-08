package com.dsdms.stock;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

class WeightedAverageTest {

    private static BigDecimal bd(String s) {
        return new BigDecimal(s);
    }

    @Test
    void worksTheSpecExample() {
        assertThat(WeightedAverage.next(10000, bd("55.0000"), 20000, bd("58.00"))).isEqualTo(bd("57.0000"));
        assertThat(WeightedAverage.next(18000, bd("57.0000"), 10000, bd("60.00"))).isEqualTo(bd("58.0714"));
    }

    @Test
    void usesLandedCostWhenNothingOnHandOrNoAverage() {
        assertThat(WeightedAverage.next(0, bd("57"), 500, bd("60"))).isEqualTo(bd("60.0000"));
        assertThat(WeightedAverage.next(-200, bd("57"), 500, bd("60"))).isEqualTo(bd("60.0000"));
        assertThat(WeightedAverage.next(5000, null, 500, bd("60"))).isEqualTo(bd("60.0000"));
    }

    @Test
    void resultHasScaleFour() {
        assertThat(WeightedAverage.next(10000, bd("55"), 20000, bd("58")).scale()).isEqualTo(4);
        assertThat(WeightedAverage.next(0, null, 1, bd("60")).scale()).isEqualTo(4);
    }
}
