/*
 * Copyright (c) 2012, 2019, Oracle and/or its affiliates. All rights reserved.
 * Copyright (c) 2012, 2022, Oracle and/or its affiliates. All rights reserved.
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
// since): the pixel writer's setColor is based on OpenJFX 21's WritableImage and GraphicsContext.
// This file is under the license above (engine/libraries/javafx/OpenJFX-LICENSE.txt), not the MIT
// license.
package javafx.scene.image;

import arena.fx.Images;
import arena.fx.Pixels;
import javafx.scene.paint.Color;

/**
 * An image whose pixels a program sets, through getPixelWriter(). As in JavaFX it keeps its pixels
 * with premultiplied alpha, so a pixel that isn't opaque reads back with its colors rounded through
 * that, and a fully transparent one as 0x00000000.
 */
public class WritableImage extends Image {
    private PixelWriter writer;

    /** A transparent image of this size (both above 0). */
    public WritableImage(int width, int height) {
        super(Images.blank(width, height));
    }

    /** A copy of the top left width x height pixels that the reader reads. */
    public WritableImage(PixelReader reader, int width, int height) {
        super(Images.copy(reader, width, height));
    }

    /** Changes this image's pixels (always the same writer). */
    public final synchronized PixelWriter getPixelWriter() {
        if (writer == null) {
            writer = new Writer();
        }
        return writer;
    }

    private final class Writer implements PixelWriter {
        @Override
        public void setArgb(int x, int y, int argb) {
            check(WritableImage.this, x, y);
            WritableImage.this.argb[y * width + x] = Pixels.stored(argb);
        }

        @Override
        public void setColor(int x, int y, Color c) {
            if (c == null) {
                throw new NullPointerException("Color cannot be null");
            }
            int a = (int) Math.round(c.getOpacity() * 255.0);
            int r = (int) Math.round(c.getRed() * 255.0);
            int g = (int) Math.round(c.getGreen() * 255.0);
            int b = (int) Math.round(c.getBlue() * 255.0);
            setArgb(x, y, (a << 24) | (r << 16) | (g << 8) | b);
        }
    }
}
