package com.dsdms.stock;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;

/** The moving weighted average cost per litre (D31). */
public final class WeightedAverage {

    private static final MathContext WIDE = new MathContext(30, RoundingMode.HALF_UP);

    private WeightedAverage() {
    }

    /** The landed cost when nothing is on hand (or no average exists yet); else the litre-weighted mean. */
    public static BigDecimal next(int onHandBefore, BigDecimal avgBefore, int litres, BigDecimal landed) {
        if (onHandBefore <= 0 || avgBefore == null) {
            return landed.setScale(4, RoundingMode.HALF_UP);
        }
        BigDecimal value = avgBefore.multiply(BigDecimal.valueOf(onHandBefore))
                .add(landed.multiply(BigDecimal.valueOf(litres)));
        return value.divide(BigDecimal.valueOf((long) onHandBefore + litres), WIDE)
                .setScale(4, RoundingMode.HALF_UP);
    }
}
