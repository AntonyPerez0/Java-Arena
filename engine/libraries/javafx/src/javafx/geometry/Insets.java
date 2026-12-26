/*
 * Copyright (c) 2008, 2017, Oracle and/or its affiliates. All rights reserved.
 * DO NOT ALTER OR REMOVE COPYRIGHT NOTICES OR THIS FILE HEADER.
 *
 * This code is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License version 2 only, as
 * published by the Free Software Foundation.  Oracle designates this
 * particular file as subject to the "Classpath" exception as provided
 * by Oracle in the LICENSE file that accompanied this code.
 *
 * This code is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public License
 * version 2 for more details (a copy is included in the LICENSE file that
 * accompanied this code).
 *
 * You should have received a copy of the GNU General Public License version
 * 2 along with this work; if not, write to the Free Software Foundation,
 * Inc., 51 Franklin St, Fifth Floor, Boston, MA 02110-1301 USA.
 *
 * Please contact Oracle, 500 Oracle Parkway, Redwood Shores, CA 94065 USA
 * or visit www.oracle.com if you need additional information or have any
 * questions.
 */
// Part of Java Arena's practice version of JavaFX. Modified for Java Arena (October 2026, and
// since): much of this class is OpenJFX 21's Insets. This file is under the license above
// (engine/libraries/javafx/OpenJFX-LICENSE.txt), not the MIT license.
package javafx.geometry;

/** The space around the inside edges of a region: top, right, bottom and left. */
public class Insets {
    /** No space on any side. */
    public static final Insets EMPTY = new Insets(0, 0, 0, 0);

    private final double top;
    private final double right;
    private final double bottom;
    private final double left;

    /** The same space on all four sides. */
    public Insets(double topRightBottomLeft) {
        this(topRightBottomLeft, topRightBottomLeft, topRightBottomLeft, topRightBottomLeft);
    }

    public Insets(double top, double right, double bottom, double left) {
        this.top = top;
        this.right = right;
        this.bottom = bottom;
        this.left = left;
    }

    public final double getTop() {
        return top;
    }

    public final double getRight() {
        return right;
    }

    public final double getBottom() {
        return bottom;
    }

    public final double getLeft() {
        return left;
    }

    /** Equal when all four sides are equal (compared with ==, as JavaFX does). */
    @Override
    public boolean equals(Object other) {
        if (other == this) {
            return true;
        }
        if (!(other instanceof Insets)) {
            return false;
        }
        Insets o = (Insets) other;
        return top == o.top && right == o.right && bottom == o.bottom && left == o.left;
    }

    /** The same hash code JavaFX 21 gives. */
    @Override
    public int hashCode() {
        long bits = 17L;
        bits = 37L * bits + Double.doubleToLongBits(top);
        bits = 37L * bits + Double.doubleToLongBits(right);
        bits = 37L * bits + Double.doubleToLongBits(bottom);
        bits = 37L * bits + Double.doubleToLongBits(left);
        return (int) (bits ^ (bits >> 32));
    }

    @Override
    public String toString() {
        return "Insets [top=" + top + ", right=" + right + ", bottom=" + bottom + ", left=" + left + "]";
    }
}
