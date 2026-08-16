// ======================================================
//  CAR PRICE PREDICTOR — Client-Side Logic
// ======================================================

(function () {
  "use strict";

  // ---------- DOM REFS ----------
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  // Steps
  const steps = [$("#step1"), $("#step2"), $("#step3")];
  const stepDots = $$(".step-dot");
  const stepLines = [$("#stepLine1"), $("#stepLine2")];
  let currentStep = 0;

  // Buttons
  const btnNext1 = $("#btnNext1");
  const btnNext2 = $("#btnNext2");
  const btnBack2 = $("#btnBack2");
  const btnBack3 = $("#btnBack3");
  const btnPredict = $("#btnPredict");

  // Model cards
  const modelCards = $$(".model-card");
  let selectedModel = "Gradient Boosting Regressor";

  // Result
  const resultContainer = $("#resultContainer");
  const resultPrice = $("#resultPrice");
  const resultModelName = $("#resultModelName");
  const resultCar = $("#resultCar");
  const resultYear = $("#resultYear");
  const resultKm = $("#resultKm");
  const resultFuel = $("#resultFuel");

  // Spinner & Toast
  const spinnerOverlay = $("#spinnerOverlay");
  const toast = $("#toast");

  // Form fields — will be populated from options
  const brandSelect = $("#brand");
  const carNameSelect = $("#car_name");
  const modelSelect = $("#model");
  const sellerTypeSelect = $("#seller_type");
  const fuelTypeSelect = $("#fuel_type");
  const transmissionSelect = $("#transmission_type");
  const seatsSelect = $("#seats");

  // Numeric inputs
  const vehicleAgeInput = $("#vehicle_age");
  const kmDrivenInput = $("#km_driven");
  const mileageInput = $("#mileage");
  const engineInput = $("#engine");
  const maxPowerInput = $("#max_power");

  // Options data (populated from API)
  let OPTIONS = null;


  // ---------- INIT ----------
  async function init() {
    try {
      const res = await fetch("/api/options");
      OPTIONS = await res.json();
      populateDropdowns();
      setNumericRanges();
    } catch (err) {
      showToast("Failed to load options. Please refresh the page.");
      console.error(err);
    }

    // Attach events
    btnNext1.addEventListener("click", () => goToStep(1));
    btnNext2.addEventListener("click", () => goToStep(2));
    btnBack2.addEventListener("click", () => goToStep(0));
    btnBack3.addEventListener("click", () => goToStep(1));
    btnPredict.addEventListener("click", submitPrediction);

    // Brand cascade → car_name & model
    brandSelect.addEventListener("change", onBrandChange);

    // Model card selection
    modelCards.forEach((card) => {
      card.addEventListener("click", () => {
        modelCards.forEach((c) => c.classList.remove("selected"));
        card.classList.add("selected");
        selectedModel = card.dataset.model;

        // Update check marks
        $("#checkGBR").textContent = selectedModel === "Gradient Boosting Regressor" ? "✓" : "";
        $("#checkRF").textContent = selectedModel === "Random Forest Regressor" ? "✓" : "";
      });
    });
  }


  // ---------- POPULATE DROPDOWNS ----------
  function populateDropdowns() {
    fillSelect(brandSelect, OPTIONS.brand);
    fillSelect(sellerTypeSelect, OPTIONS.seller_type);
    fillSelect(fuelTypeSelect, OPTIONS.fuel_type);
    fillSelect(transmissionSelect, OPTIONS.transmission_type);

    // Seats
    seatsSelect.innerHTML = '<option value="">Select…</option>';
    OPTIONS.seats.forEach((s) => {
      const opt = document.createElement("option");
      opt.value = s;
      opt.textContent = s;
      seatsSelect.appendChild(opt);
    });
  }

  function fillSelect(selectEl, values) {
    const placeholder = selectEl.querySelector("option")?.textContent || "Select…";
    selectEl.innerHTML = `<option value="">${placeholder}</option>`;
    values.forEach((val) => {
      const opt = document.createElement("option");
      opt.value = val;
      opt.textContent = val;
      selectEl.appendChild(opt);
    });
  }


  // ---------- BRAND CASCADE ----------
  function onBrandChange() {
    const brand = brandSelect.value;

    // Reset
    carNameSelect.innerHTML = '<option value="">Select car…</option>';
    modelSelect.innerHTML = '<option value="">Select model…</option>';

    if (!brand || !OPTIONS) return;

    // Car names
    const cars = OPTIONS.brand_car_map[brand] || [];
    cars.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c;
      opt.textContent = c;
      carNameSelect.appendChild(opt);
    });

    // Models
    const models = OPTIONS.brand_model_map[brand] || [];
    models.forEach((m) => {
      const opt = document.createElement("option");
      opt.value = m;
      opt.textContent = m;
      modelSelect.appendChild(opt);
    });
  }


  // ---------- NUMERIC RANGES ----------
  function setNumericRanges() {
    const numInfo = OPTIONS.numeric;

    setRange(vehicleAgeInput, numInfo.vehicle_age, "vehicle_age_hint");
    setRange(kmDrivenInput, numInfo.km_driven, "km_driven_hint");
    setRange(mileageInput, numInfo.mileage, "mileage_hint");
    setRange(engineInput, numInfo.engine, "engine_hint");
    setRange(maxPowerInput, numInfo.max_power, "max_power_hint");
  }

  function setRange(input, info, hintId) {
    input.min = info.min;
    input.max = info.max;
    input.step = info.step;
    input.value = info.median;

    const hint = $(`#${hintId}`);
    if (hint) {
      hint.textContent = `Range: ${formatNum(info.min)} – ${formatNum(info.max)}`;
    }
  }

  function formatNum(n) {
    if (n >= 100000) return (n / 100000).toFixed(1) + "L";
    if (n >= 1000) return (n / 1000).toFixed(1) + "K";
    return n.toLocaleString("en-IN");
  }


  // ---------- STEP NAVIGATION ----------
  function goToStep(stepIndex) {
    // Validate current step before going forward
    if (stepIndex > currentStep && !validateStep(currentStep)) return;

    // Hide current
    steps[currentStep].classList.remove("active");

    // Show target
    currentStep = stepIndex;
    steps[currentStep].classList.add("active");

    // Update step dots
    stepDots.forEach((dot, i) => {
      dot.classList.remove("active", "completed");
      if (i < currentStep) dot.classList.add("completed");
      if (i === currentStep) dot.classList.add("active");
    });

    // Update step lines
    stepLines.forEach((line, i) => {
      if (i < currentStep) {
        line.classList.add("filled");
      } else {
        line.classList.remove("filled");
      }
    });

    // Scroll to top of card
    $(".glass-card").scrollIntoView({ behavior: "smooth", block: "start" });
  }


  // ---------- VALIDATION ----------
  function validateStep(step) {
    const fields = getFieldsForStep(step);
    let valid = true;

    for (const field of fields) {
      const el = $(`#${field}`);
      if (!el) continue;

      if (!el.value || el.value === "") {
        highlightError(el);
        valid = false;
      }
    }

    if (!valid) {
      showToast("Please fill in all required fields.");
    }

    return valid;
  }

  function getFieldsForStep(step) {
    if (step === 0) return ["brand", "car_name", "model", "vehicle_age", "seller_type", "fuel_type"];
    if (step === 1) return ["km_driven", "transmission_type", "mileage", "engine", "max_power", "seats"];
    return [];
  }

  function highlightError(el) {
    el.style.borderColor = "#ff4444";
    el.style.boxShadow = "0 0 0 3px rgba(255, 68, 68, 0.15)";

    setTimeout(() => {
      el.style.borderColor = "";
      el.style.boxShadow = "";
    }, 2000);
  }


  // ---------- PREDICTION ----------
  async function submitPrediction() {
    // Collect all values
    const data = {
      car_name: carNameSelect.value,
      brand: brandSelect.value,
      model: modelSelect.value,
      vehicle_age: parseFloat(vehicleAgeInput.value),
      km_driven: parseFloat(kmDrivenInput.value),
      seller_type: sellerTypeSelect.value,
      fuel_type: fuelTypeSelect.value,
      transmission_type: transmissionSelect.value,
      mileage: parseFloat(mileageInput.value),
      engine: parseFloat(engineInput.value),
      max_power: parseFloat(maxPowerInput.value),
      seats: parseFloat(seatsSelect.value),
      model_choice: selectedModel,
    };

    // Final validation
    for (const [key, val] of Object.entries(data)) {
      if (val === "" || val === undefined || (typeof val === "number" && isNaN(val))) {
        showToast(`Please fill in "${key.replace(/_/g, " ")}".`);
        return;
      }
    }

    // Show spinner
    showSpinner(true);
    btnPredict.disabled = true;

    try {
      const res = await fetch("/api/predict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      const result = await res.json();

      if (!res.ok) {
        showToast(result.error || "Prediction failed.");
        return;
      }

      // Display result
      showResult(result, data);

    } catch (err) {
      showToast("Network error. Please try again.");
      console.error(err);
    } finally {
      showSpinner(false);
      btnPredict.disabled = false;
    }
  }


  // ---------- DISPLAY RESULT ----------
  function showResult(result, inputData) {
    resultContainer.classList.add("visible");

    // Animate counter
    animateCounter(resultPrice, result.predicted_price);

    // Details
    resultModelName.textContent = result.model_used;
    resultCar.textContent = inputData.car_name;
    resultYear.textContent = `${inputData.vehicle_age} yr${inputData.vehicle_age !== 1 ? "s" : ""} old`;
    resultKm.textContent = parseInt(inputData.km_driven).toLocaleString("en-IN") + " km";
    resultFuel.textContent = inputData.fuel_type;

    // Scroll into view
    setTimeout(() => {
      resultContainer.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 300);
  }


  // ---------- COUNTER ANIMATION ----------
  function animateCounter(el, target) {
    const duration = 1500;
    const startTime = performance.now();
    const start = 0;

    function update(now) {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);

      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(start + (target - start) * eased);

      el.textContent = "₹" + current.toLocaleString("en-IN");

      if (progress < 1) {
        requestAnimationFrame(update);
      }
    }

    requestAnimationFrame(update);
  }


  // ---------- SPINNER ----------
  function showSpinner(show) {
    if (show) {
      spinnerOverlay.classList.add("visible");
    } else {
      spinnerOverlay.classList.remove("visible");
    }
  }


  // ---------- TOAST ----------
  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("visible");

    setTimeout(() => {
      toast.classList.remove("visible");
    }, 3500);
  }


  // ---------- BOOT ----------
  document.addEventListener("DOMContentLoaded", init);
})();
