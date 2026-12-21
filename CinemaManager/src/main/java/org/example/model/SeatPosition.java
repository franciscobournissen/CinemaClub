package org.example.model;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

import java.util.Objects;

/** 1-based seat position within a room (same convention as tickets). */
@Embeddable
public class SeatPosition {

    @Column(name = "row_number", nullable = false)
    private int rowNumber;

    @Column(name = "col_number", nullable = false)
    private int colNumber;

    public SeatPosition() {
    }

    public SeatPosition(int rowNumber, int colNumber) {
        this.rowNumber = rowNumber;
        this.colNumber = colNumber;
    }

    public int getRowNumber() { return rowNumber; }
    public void setRowNumber(int rowNumber) { this.rowNumber = rowNumber; }

    public int getColNumber() { return colNumber; }
    public void setColNumber(int colNumber) { this.colNumber = colNumber; }

    @Override
    public boolean equals(Object o) {
        return o instanceof SeatPosition p && p.rowNumber == rowNumber && p.colNumber == colNumber;
    }

    @Override
    public int hashCode() {
        return Objects.hash(rowNumber, colNumber);
    }
}
