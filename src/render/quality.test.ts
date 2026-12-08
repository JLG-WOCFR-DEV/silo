import { describe, expect, it } from 'vitest';
import {
  QUALITY_PROFILES,
  detectHardwareQualityTier,
  isQualityMode,
  stepDownQualityTier,
} from './quality';

describe('SILO quality detection', () => {
  it('classifies software renderers and ultra-low hardware as very-low', () => {
    expect(detectHardwareQualityTier({ renderer: 'Google SwiftShader' })).toBe('very-low');
    expect(detectHardwareQualityTier({ renderer: 'llvmpipe (LLVM 15.0)', cores: 8 })).toBe('very-low');
    expect(detectHardwareQualityTier({ cores: 2, memoryGb: 4 })).toBe('very-low');
    expect(detectHardwareQualityTier({ cores: 8, memoryGb: 2 })).toBe('very-low');
  });

  it('classifies office iGPUs as low or very-low depending on CPU/RAM/battery', () => {
    expect(detectHardwareQualityTier({ renderer: 'ANGLE (Intel, Intel(R) UHD Graphics 620)', cores: 8, memoryGb: 16 })).toBe('low');
    expect(detectHardwareQualityTier({ renderer: 'ANGLE (Intel, Intel(R) UHD Graphics 620)', cores: 4, memoryGb: 8 })).toBe('very-low');
    expect(detectHardwareQualityTier({ renderer: 'Intel Iris Xe Graphics', cores: 8, memoryGb: 16, onBattery: true })).toBe('very-low');
  });

  it('keeps discrete and high-end GPUs on standard when plugged in', () => {
    expect(detectHardwareQualityTier({ renderer: 'NVIDIA GeForce RTX 4070', cores: 16, memoryGb: 32 })).toBe('standard');
    expect(detectHardwareQualityTier({ renderer: 'Apple M4', cores: 10, memoryGb: 16 })).toBe('standard');
    expect(detectHardwareQualityTier({ renderer: 'NVIDIA GeForce RTX 4070', cores: 16, onBattery: true })).toBe('low');
  });

  it('steps down monotonically and disables heavy passes on very-low', () => {
    expect(stepDownQualityTier('standard')).toBe('low');
    expect(stepDownQualityTier('low')).toBe('very-low');
    expect(stepDownQualityTier('very-low')).toBeNull();
    expect(QUALITY_PROFILES['very-low'].shadows).toBe(false);
    expect(QUALITY_PROFILES['very-low'].ao).toBe(false);
    expect(QUALITY_PROFILES['very-low'].bloom).toBe(false);
    expect(QUALITY_PROFILES['very-low'].cloudSteps).toBe(0);
    expect(isQualityMode('very-low')).toBe(true);
    expect(isQualityMode('ultra')).toBe(false);
  });
});
