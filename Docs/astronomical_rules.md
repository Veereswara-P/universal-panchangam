# Astronomical Rules & Math

This document details the specific mathematical constraints and traditional rules implemented in the Universal Panchangam Engine.

## 1. The Vedic Day (Savana Dina)
The most critical rule in Panchangam generation is the definition of a day. 
- **Western Day:** 00:00 (Midnight) to 23:59.
- **Vedic Day:** Sunrise to the following day's Sunrise.

**System Impact:** If an event (like a Karana or Nakshatra ending) occurs at `03:17 AM` on March 23, it legally belongs to the March 22 almanac. The engine calculates these boundaries by identifying events where the decimal hour $H_{event} < H_{sunrise}$ and shifting them by $+24$ hours relative to the previous day's snapshot, effectively rendering them as `Next Day`.

## 2. Sunrise & Sunset
To achieve exact Drik (Observational) precision, the geometric center of the Sun is insufficient. We calculate the hour angle ($H$) using the standard zenith distance $Z = 90.833^\circ$ (which accounts for $34'$ atmospheric refraction and $16'$ semi-diameter).

$$ \cos(H) = \frac{\cos(Z) - \sin(Lat)\sin(Dec)}{\cos(Lat)\cos(Dec)} $$

This shifts sunrise earlier and sunset later by approximately ~3–4 minutes compared to pure geometric calculations.

## 3. The Five Limbs (Panchangam)

### Tithi (Lunar Day)
Tithi is calculated via the angular distance between the Moon ($L_m$) and the Sun ($L_s$).
- $Difference = L_m - L_s \pmod{360}$
- $Tithi\_Number = \lceil \frac{Difference}{12} \rceil$

### Karana (Half-Tithi)
A Karana is exactly half of a Tithi ($6^\circ$).
To find the exact time a Karana ends, we use linear interpolation across the 24-hour change in the Moon-Sun angular distance. 
- $K_1$ ends at: $(Tithi - 1) \times 12 + 6$ degrees.
- $K_2$ ends at: $Tithi \times 12$ degrees.

### Nakshatra (Lunar Mansion)
The ecliptic ($360^\circ$) is divided into 27 equal Nakshatras, each spanning exactly $13^\circ 20'$ ($ \frac{40}{3}^\circ = 13.333333...^\circ $).
Lunar longitude $L_m$ is normalized to $[0^\circ, 360^\circ)$:
- $Nakshatra\_Number = \left\lfloor \frac{L_m \pmod{360}}{40/3} \right\rfloor + 1$
At exactly $360^\circ$ (or $0^\circ$), the value evaluates to Nakshatra 1 (Ashwini), correctly cycling through the 27 asterisms.

## 4. Auspicious Periods

### Durmuhurtham
A period of inauspicious time during the day. The length of a Muhurtham is directly proportional to the actual daylight duration (Sunrise to Sunset).
- $Day\_Duration = Sunset - Sunrise$
- $One\_Muhurtha = \frac{Day\_Duration}{15}$
Specific ordinal indices (e.g., 8th and 11th on Monday) dictate when the Durmuhurtham occurs.

### Varjyam (Thyajya) & Amrita Kalam
Both periods are derived directly from the active Nakshatra. They start at a specific *Ghati offset* measured from the **start of the Nakshatra** (not sunrise).
Because a Nakshatra rarely lasts exactly 60 Ghatis (24 hours), the traditional offset (e.g., 18 Ghatis for Uttara Phalguni, 30 Ghatis for Revati) must be scaled proportionally based on the true duration of the Nakshatra:
- $Scale\_Ratio = \frac{True\_Duration\_Hours \times 2.5}{60.0} = \frac{True\_Duration\_Hours}{24.0}$
- $Actual\_Offset\_Hours = Table\_Offset \times Scale\_Ratio \times 0.4$
- $Event\_Duration\_Hours = 4.0 \times Scale\_Ratio \times 0.4$ (4 Ghatis base duration, proportionally scaled)
- Standard Telugu / South Indian offsets follow classical texts (*Muhurtha Martanda*, *Kalamrita*), ensuring exact alignment with regional almanacs.
