use sha2::{Digest, Sha256};
use std::f32::consts::PI;

/// Allocate memory in WASM heap
#[no_mangle]
pub extern "C" fn alloc(size: usize) -> *mut u8 {
    let mut buf = Vec::with_capacity(size);
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

/// Deallocate memory in WASM heap
#[no_mangle]
pub extern "C" fn dealloc(ptr: *mut u8, size: usize) {
    if !ptr.is_null() {
        unsafe {
            let _ = Vec::from_raw_parts(ptr, 0, size);
        }
    }
}

/// Compute SHA256 of raw bytes
/// Output buffer must be at least 65 bytes (64 hex characters + null terminator)
#[no_mangle]
pub extern "C" fn sha256_bytes(input_ptr: *const u8, input_len: usize, output_hex_ptr: *mut u8) -> usize {
    if input_ptr.is_null() || output_hex_ptr.is_null() {
        return 0;
    }

    let input_slice = unsafe { std::slice::from_raw_parts(input_ptr, input_len) };
    let mut hasher = Sha256::new();
    hasher.update(input_slice);
    let hash_bytes = hasher.finalize();

    // Format as 64-char lowercase hex
    const HEX_CHARS: &[u8; 16] = b"0123456789abcdef";
    unsafe {
        for (i, &byte) in hash_bytes.iter().enumerate() {
            *output_hex_ptr.add(i * 2) = HEX_CHARS[(byte >> 4) as usize];
            *output_hex_ptr.add(i * 2 + 1) = HEX_CHARS[(byte & 0x0F) as usize];
        }
        *output_hex_ptr.add(64) = 0; // null terminate
    }

    64
}

/// Compute 64-bit Difference Hash (dHash) from RGBA pixels
/// Downsamples image to 9x8 luminance matrix and compares adjacent columns.
/// Produces a robust perceptual visual fingerprint.
#[no_mangle]
pub extern "C" fn compute_dhash(rgba_ptr: *const u8, width: usize, height: usize) -> u64 {
    if rgba_ptr.is_null() || width == 0 || height == 0 {
        return 0;
    }

    let src = unsafe { std::slice::from_raw_parts(rgba_ptr, width * height * 4) };

    // 9 columns by 8 rows grid of grayscale values
    let mut grid = [0.0f32; 9 * 8];

    // Compute average luminance for each of the 9x8 cells using area averaging
    let cell_w = width as f32 / 9.0;
    let cell_h = height as f32 / 8.0;

    for row in 0..8 {
        let y_start = (row as f32 * cell_h) as usize;
        let y_end = (((row + 1) as f32 * cell_h) as usize).min(height);
        let h_span = (y_end - y_start).max(1);

        for col in 0..9 {
            let x_start = (col as f32 * cell_w) as usize;
            let x_end = (((col + 1) as f32 * cell_w) as usize).min(width);
            let w_span = (x_end - x_start).max(1);

            let mut sum_luma = 0.0f32;
            let sample_count = (h_span * w_span) as f32;

            for y in y_start..y_end {
                let row_offset = y * width * 4;
                for x in x_start..x_end {
                    let idx = row_offset + x * 4;
                    let r = src[idx] as f32;
                    let g = src[idx + 1] as f32;
                    let b = src[idx + 2] as f32;
                    // Standard Rec. 601 perceptual luminance formula
                    sum_luma += 0.299 * r + 0.587 * g + 0.114 * b;
                }
            }

            grid[row * 9 + col] = sum_luma / sample_count;
        }
    }

    // Build 64-bit hash: for each of the 8 rows, compare 8 adjacent pairs (col[i] > col[i+1])
    let mut hash: u64 = 0;
    let mut bit_index = 0;

    for row in 0..8 {
        for col in 0..8 {
            let left = grid[row * 9 + col];
            let right = grid[row * 9 + col + 1];
            if left > right {
                hash |= 1u64 << bit_index;
            }
            bit_index += 1;
        }
    }

    hash
}

/// Calculate Hamming distance between two 64-bit visual hashes.
/// Distance <= 5 indicates visual duplicate or minor crop/color variation.
#[no_mangle]
pub extern "C" fn dhash_distance(hash_a: u64, hash_b: u64) -> u32 {
    (hash_a ^ hash_b).count_ones()
}

/// Lanczos-3 Sinc kernel
#[inline(always)]
fn sinc(x: f32) -> f32 {
    if x.abs() < 1e-5 {
        1.0
    } else {
        let px = PI * x;
        px.sin() / px
    }
}

#[inline(always)]
fn lanczos3_kernel(x: f32) -> f32 {
    let ax = x.abs();
    if ax < 3.0 {
        sinc(ax) * sinc(ax / 3.0)
    } else {
        0.0
    }
}

/// High-Precision Lanczos-3 Image Resampler for RGBA Pixels
/// Performs 2-pass separable convolution (horizontal pass, then vertical pass).
/// Produces exceptionally sharp, high-fidelity downsampled stock images for AI Vision models.
#[no_mangle]
pub extern "C" fn lanczos3_resample_rgba(
    src_ptr: *const u8,
    src_w: usize,
    src_h: usize,
    dst_ptr: *mut u8,
    dst_w: usize,
    dst_h: usize,
) -> usize {
    if src_ptr.is_null() || dst_ptr.is_null() || src_w == 0 || src_h == 0 || dst_w == 0 || dst_h == 0 {
        return 0;
    }

    let src = unsafe { std::slice::from_raw_parts(src_ptr, src_w * src_h * 4) };
    let dst = unsafe { std::slice::from_raw_parts_mut(dst_ptr, dst_w * dst_h * 4) };

    let x_scale = src_w as f32 / dst_w as f32;
    let y_scale = src_h as f32 / dst_h as f32;

    // Filter radius: expanded for downscaling to avoid aliasing (Nyquist rule)
    let rx = (3.0 * x_scale.max(1.0)).ceil() as isize;
    let ry = (3.0 * y_scale.max(1.0)).ceil() as isize;

    // Temporary intermediate buffer for horizontal pass: size is (dst_w * src_h * 4 floats)
    let mut temp = vec![0.0f32; dst_w * src_h * 4];

    // Pass 1: Horizontal convolution (src_w -> dst_w)
    for y in 0..src_h {
        let src_row = y * src_w * 4;
        let temp_row = y * dst_w * 4;

        for dx in 0..dst_w {
            let center_x = (dx as f32 + 0.5) * x_scale - 0.5;
            let mut sum_r = 0.0f32;
            let mut sum_g = 0.0f32;
            let mut sum_b = 0.0f32;
            let mut sum_a = 0.0f32;
            let mut weight_sum = 0.0f32;

            let start_x = (center_x.floor() as isize - rx).max(0);
            let end_x = (center_x.ceil() as isize + rx).min(src_w as isize - 1);

            for sx in start_x..=end_x {
                let dist = (sx as f32 - center_x) / x_scale.max(1.0);
                let w = lanczos3_kernel(dist);
                if w.abs() > 1e-6 {
                    let idx = src_row + (sx as usize) * 4;
                    sum_r += src[idx] as f32 * w;
                    sum_g += src[idx + 1] as f32 * w;
                    sum_b += src[idx + 2] as f32 * w;
                    sum_a += src[idx + 3] as f32 * w;
                    weight_sum += w;
                }
            }

            let inv_w = if weight_sum.abs() > 1e-6 { 1.0 / weight_sum } else { 1.0 };
            let t_idx = temp_row + dx * 4;
            temp[t_idx] = sum_r * inv_w;
            temp[t_idx + 1] = sum_g * inv_w;
            temp[t_idx + 2] = sum_b * inv_w;
            temp[t_idx + 3] = sum_a * inv_w;
        }
    }

    // Pass 2: Vertical convolution (src_h -> dst_h) from temp to dst
    for dy in 0..dst_h {
        let center_y = (dy as f32 + 0.5) * y_scale - 0.5;
        let start_y = (center_y.floor() as isize - ry).max(0);
        let end_y = (center_y.ceil() as isize + ry).min(src_h as isize - 1);

        let dst_row = dy * dst_w * 4;

        for dx in 0..dst_w {
            let mut sum_r = 0.0f32;
            let mut sum_g = 0.0f32;
            let mut sum_b = 0.0f32;
            let mut sum_a = 0.0f32;
            let mut weight_sum = 0.0f32;

            for sy in start_y..=end_y {
                let dist = (sy as f32 - center_y) / y_scale.max(1.0);
                let w = lanczos3_kernel(dist);
                if w.abs() > 1e-6 {
                    let idx = (sy as usize) * dst_w * 4 + dx * 4;
                    sum_r += temp[idx] * w;
                    sum_g += temp[idx + 1] * w;
                    sum_b += temp[idx + 2] * w;
                    sum_a += temp[idx + 3] * w;
                    weight_sum += w;
                }
            }

            let inv_w = if weight_sum.abs() > 1e-6 { 1.0 / weight_sum } else { 1.0 };
            let out_idx = dst_row + dx * 4;
            dst[out_idx] = (sum_r * inv_w).clamp(0.0, 255.0) as u8;
            dst[out_idx + 1] = (sum_g * inv_w).clamp(0.0, 255.0) as u8;
            dst[out_idx + 2] = (sum_b * inv_w).clamp(0.0, 255.0) as u8;
            dst[out_idx + 3] = (sum_a * inv_w).clamp(0.0, 255.0) as u8;
        }
    }

    dst_w * dst_h * 4
}
