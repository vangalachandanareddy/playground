import { readFileSync } from "fs";

const DUMP_DIR = "C:/Users/prash/.bob/playground/.bob/tmp/office-dumps/Aqua_Signal_Groundwater_Dashboard_Ready (1)-176d11c2";
const lines = readFileSync(DUMP_DIR + "/data.txt", "utf8").trim().split("\n");

// Column mapping (from header row analysis)
// A=Record_ID, B=Year, C=Month, D=District, E=Mandal, F=Latitude, G=Longitude
// H=Rainfall_mm, I=Temperature_C, J=Groundwater_Level_m, K=Previous_Month_GW_Level_m
// L=Groundwater_Depth_Change_m, M=Borewell_Depth_m, N=Borewell_Yield_LPM
// O=Water_Consumption_MLD, P=Groundwater_Recharge_mm, Q=Extraction_Rate_Percent
// R=Groundwater_Stress_Category, S=Borewell_Success_Status, T=Prediction_Risk_Level
// U=Observation_Date, V=Year_Month, W=Month_Number, X=Quarter, Y=Season
// Z=Stress_Rank, AA=Stress_Score, AB=Borewell_Success_Flag, AC=Risk_Rank
// AD=Extraction_Band, AE=Rainfall_Category, AF=Borewell_Yield_Category
// AG=High_Stress_Flag, AH=High_Risk_Flag

const colMap = {};
let totalRecords = 0;
const districts = new Set();
const mandals = new Set();
const years = new Set();
const months = new Set();

// Numerical accumulators
let gwSum = 0, gwMin = Infinity, gwMax = -Infinity;
let rainSum = 0, rainMin = Infinity, rainMax = -Infinity;
let tempSum = 0;
let borewellDepthSum = 0, borewellYieldSum = 0;
let rechargeSum = 0, extractionSum = 0;
let gwChangeSum = 0;
let numCount = 0;

// District-level aggregates
const districtGW = {};        // sum, count
const districtRain = {};
const districtYield = {};
const districtExtraction = {};
const districtStressCount = {}; // count of High stress
const districtTotalCount = {};
const districtDepletionSum = {}; // sum of negative changes

// Month-level aggregates
const monthGW = {};
const monthRain = {};

// Year-level aggregates
const yearGW = {};
const yearGWChange = {};

// Mandal-level aggregates  
const mandalGW = {};
const mandalDepletionSum = {};

// Stress category counts
const stressCounts = {};
const riskLevelCounts = {};
const borewellSuccessCounts = {};

// Correlation data (sample arrays for correlation)
const rainArr = [], gwArr = [], tempArr = [], borewellYieldArr = [], borewellDepthArr = [], rechargeArr = [], extractionArr = [];

// Missing value tracking
let missingGW = 0, missingRain = 0, missingTemp = 0, missingYield = 0;

for (const line of lines) {
    if (!line.trim()) continue;
    const tabIdx = line.indexOf("\t");
    if (tabIdx === -1) continue;
    const header = line.slice(0, tabIdx);
    const cellPart = line.slice(tabIdx + 1);

    const rowMatch = header.match(/row\[(\d+)\]/);
    if (!rowMatch) continue;
    const rowNum = parseInt(rowMatch[1]);

    const record = {};
    for (const cell of cellPart.split("\t")) {
        const eqIdx = cell.indexOf("=");
        if (eqIdx === -1) continue;
        const key = cell.slice(0, eqIdx);
        const val = cell.slice(eqIdx + 1);
        const col = key.replace(/\d+$/, "");
        record[col] = val;
    }

    if (rowNum === 1) {
        for (const [col, name] of Object.entries(record)) colMap[col] = name;
        continue;
    }

    totalRecords++;
    numCount++;

    const year = record["B"] || "";
    const month = record["C"] || "";
    const district = record["D"] || "";
    const mandal = record["E"] || "";
    const rainfall = parseFloat(record["H"] ?? "");
    const temp = parseFloat(record["I"] ?? "");
    const gw = parseFloat(record["J"] ?? "");
    const prevGW = parseFloat(record["K"] ?? "");
    const gwChange = parseFloat(record["L"] ?? "");
    const borewellDepth = parseFloat(record["M"] ?? "");
    const borewellYield = parseFloat(record["N"] ?? "");
    const consumption = parseFloat(record["O"] ?? "");
    const recharge = parseFloat(record["P"] ?? "");
    const extraction = parseFloat(record["Q"] ?? "");
    const stressCategory = record["R"] || "";
    const borewellSuccess = record["S"] || "";
    const riskLevel = record["T"] || "";
    const stressScore = parseFloat(record["AA"] ?? "");

    if (year) years.add(year);
    if (month) months.add(month);
    if (district) districts.add(district);
    if (mandal) mandals.add(mandal);

    // GW level
    if (!isNaN(gw)) {
        gwSum += gw;
        if (gw < gwMin) gwMin = gw;
        if (gw > gwMax) gwMax = gw;
        gwArr.push(gw);
        
        if (!districtGW[district]) districtGW[district] = { sum: 0, count: 0 };
        districtGW[district].sum += gw;
        districtGW[district].count++;

        if (!monthGW[month]) monthGW[month] = { sum: 0, count: 0 };
        monthGW[month].sum += gw;
        monthGW[month].count++;

        if (!yearGW[year]) yearGW[year] = { sum: 0, count: 0 };
        yearGW[year].sum += gw;
        yearGW[year].count++;

        if (!mandalGW[`${district}|${mandal}`]) mandalGW[`${district}|${mandal}`] = { sum: 0, count: 0, maxGW: -Infinity, minGW: Infinity };
        mandalGW[`${district}|${mandal}`].sum += gw;
        mandalGW[`${district}|${mandal}`].count++;
        if (gw > mandalGW[`${district}|${mandal}`].maxGW) mandalGW[`${district}|${mandal}`].maxGW = gw;
        if (gw < mandalGW[`${district}|${mandal}`].minGW) mandalGW[`${district}|${mandal}`].minGW = gw;
    } else missingGW++;

    // Rainfall
    if (!isNaN(rainfall)) {
        rainSum += rainfall;
        if (rainfall < rainMin) rainMin = rainfall;
        if (rainfall > rainMax) rainMax = rainfall;
        rainArr.push(rainfall);

        if (!districtRain[district]) districtRain[district] = { sum: 0, count: 0 };
        districtRain[district].sum += rainfall;
        districtRain[district].count++;

        if (!monthRain[month]) monthRain[month] = { sum: 0, count: 0 };
        monthRain[month].sum += rainfall;
        monthRain[month].count++;
    } else missingRain++;

    // Temperature
    if (!isNaN(temp)) {
        tempSum += temp;
        tempArr.push(temp);
    } else missingTemp++;

    // Borewell
    if (!isNaN(borewellYield)) {
        borewellYieldSum += borewellYield;
        borewellYieldArr.push(borewellYield);
        if (!districtYield[district]) districtYield[district] = { sum: 0, count: 0 };
        districtYield[district].sum += borewellYield;
        districtYield[district].count++;
    } else missingYield++;

    if (!isNaN(borewellDepth)) {
        borewellDepthSum += borewellDepth;
        borewellDepthArr.push(borewellDepth);
    }

    // Recharge
    if (!isNaN(recharge)) {
        rechargeSum += recharge;
        rechargeArr.push(recharge);
    }

    // Extraction
    if (!isNaN(extraction)) {
        extractionSum += extraction;
        extractionArr.push(extraction);
        if (!districtExtraction[district]) districtExtraction[district] = { sum: 0, count: 0 };
        districtExtraction[district].sum += extraction;
        districtExtraction[district].count++;
    }

    // GW Change (depletion tracking)
    if (!isNaN(gwChange)) {
        gwChangeSum += gwChange;
        if (!yearGWChange[year]) yearGWChange[year] = { sum: 0, count: 0 };
        yearGWChange[year].sum += gwChange;
        yearGWChange[year].count++;

        if (!mandalDepletionSum[`${district}|${mandal}`]) mandalDepletionSum[`${district}|${mandal}`] = { sum: 0, count: 0 };
        mandalDepletionSum[`${district}|${mandal}`].sum += gwChange;
        mandalDepletionSum[`${district}|${mandal}`].count++;
    }

    // Stress
    if (stressCategory) {
        stressCounts[stressCategory] = (stressCounts[stressCategory] || 0) + 1;
        if (!districtStressCount[district]) districtStressCount[district] = 0;
        if (!districtTotalCount[district]) districtTotalCount[district] = 0;
        districtTotalCount[district]++;
        if (stressCategory === "High" || stressCategory === "Critical") {
            districtStressCount[district]++;
        }
    }

    // Risk level
    if (riskLevel) {
        riskLevelCounts[riskLevel] = (riskLevelCounts[riskLevel] || 0) + 1;
    }

    // Borewell success
    if (borewellSuccess) {
        borewellSuccessCounts[borewellSuccess] = (borewellSuccessCounts[borewellSuccess] || 0) + 1;
    }
}

// === COMPUTED METRICS ===
const avgGW = gwSum / numCount;
const avgRain = rainSum / numCount;
const avgTemp = tempSum / numCount;
const avgYield = borewellYieldSum / numCount;
const avgBorewellDepth = borewellDepthSum / numCount;
const avgRecharge = rechargeSum / numCount;
const avgExtraction = extractionSum / numCount;

// District with highest/lowest GW
let highestGWDistrict = "", highestGW = -Infinity;
let lowestGWDistrict = "", lowestGW = Infinity;
for (const [d, v] of Object.entries(districtGW)) {
    const avg = v.sum / v.count;
    if (avg > highestGW) { highestGW = avg; highestGWDistrict = d; }
    if (avg < lowestGW) { lowestGW = avg; lowestGWDistrict = d; }
}

// District with highest rainfall
let highestRainDistrict = "", highestRain = -Infinity;
for (const [d, v] of Object.entries(districtRain)) {
    const avg = v.sum / v.count;
    if (avg > highestRain) { highestRain = avg; highestRainDistrict = d; }
}

// District with highest borewell yield
let highestYieldDistrict = "", highestYield = -Infinity;
let lowestYieldDistrict = "", lowestYield = Infinity;
for (const [d, v] of Object.entries(districtYield)) {
    const avg = v.sum / v.count;
    if (avg > highestYield) { highestYield = avg; highestYieldDistrict = d; }
    if (avg < lowestYield) { lowestYield = avg; lowestYieldDistrict = d; }
}

// District with highest stress (highest % of high/critical stress records)
let highestStressDistrict = "", highestStressPct = -Infinity;
for (const [d, v] of Object.entries(districtStressCount)) {
    const pct = (v / districtTotalCount[d]) * 100;
    if (pct > highestStressPct) { highestStressPct = pct; highestStressDistrict = d; }
}

// District with highest extraction rate
let highestExtractionDistrict = "", highestExtractionRate = -Infinity;
for (const [d, v] of Object.entries(districtExtraction)) {
    const avg = v.sum / v.count;
    if (avg > highestExtractionRate) { highestExtractionRate = avg; highestExtractionDistrict = d; }
}

// Mandal with max and min GW depth
let maxDepthMandal = "", maxDepth = -Infinity;
let minDepthMandal = "", minDepth = Infinity;
for (const [key, v] of Object.entries(mandalGW)) {
    const avg = v.sum / v.count;
    if (avg > maxDepth) { maxDepth = avg; maxDepthMandal = key; }
    if (avg < minDepth) { minDepth = avg; minDepthMandal = key; }
}

// Mandal with max depletion (most negative avg change)
let maxDepletionMandal = "", maxDepletionVal = Infinity;
for (const [key, v] of Object.entries(mandalDepletionSum)) {
    const avg = v.sum / v.count;
    if (avg < maxDepletionVal) { maxDepletionVal = avg; maxDepletionMandal = key; }
}

// Month with highest/lowest GW
let maxGWMonth = "", maxGWMonthVal = -Infinity;
let minGWMonth = "", minGWMonthVal = Infinity;
for (const [m, v] of Object.entries(monthGW)) {
    const avg = v.sum / v.count;
    if (avg > maxGWMonthVal) { maxGWMonthVal = avg; maxGWMonth = m; }
    if (avg < minGWMonthVal) { minGWMonthVal = avg; minGWMonth = m; }
}

// Year with greatest groundwater decline (most negative avg change)
let worstDeclineYear = "", worstDeclineVal = Infinity;
for (const [y, v] of Object.entries(yearGWChange)) {
    const avg = v.sum / v.count;
    if (avg < worstDeclineVal) { worstDeclineVal = avg; worstDeclineYear = y; }
}

// Top 5 districts by average GW (sorted)
const districtGWAvg = Object.entries(districtGW).map(([d, v]) => ({ district: d, avg: (v.sum / v.count).toFixed(2) }));
districtGWAvg.sort((a, b) => parseFloat(b.avg) - parseFloat(a.avg));

// All districts by stress %
const districtStressPct = Object.entries(districtTotalCount).map(([d, total]) => ({
    district: d,
    stressPct: (((districtStressCount[d] || 0) / total) * 100).toFixed(1),
    total
}));
districtStressPct.sort((a, b) => parseFloat(b.stressPct) - parseFloat(a.stressPct));

// All districts by average yield
const districtYieldAvg = Object.entries(districtYield).map(([d, v]) => ({ district: d, avg: (v.sum / v.count).toFixed(2) }));
districtYieldAvg.sort((a, b) => parseFloat(b.avg) - parseFloat(a.avg));

// All districts by average rainfall
const districtRainAvg = Object.entries(districtRain).map(([d, v]) => ({ district: d, avg: (v.sum / v.count).toFixed(2) }));
districtRainAvg.sort((a, b) => parseFloat(b.avg) - parseFloat(a.avg));

// Monthly GW averages sorted by month number
const monthOrder = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const monthGWAvg = monthOrder.map(m => ({
    month: m,
    avgGW: monthGW[m] ? (monthGW[m].sum / monthGW[m].count).toFixed(2) : "N/A",
    avgRain: monthRain[m] ? (monthRain[m].sum / monthRain[m].count).toFixed(2) : "N/A"
}));

// Year GW averages
const yearGWAvg = Object.entries(yearGW).map(([y, v]) => ({ year: y, avg: (v.sum / v.count).toFixed(2), change: yearGWChange[y] ? (yearGWChange[y].sum / yearGWChange[y].count).toFixed(3) : "N/A" }));
yearGWAvg.sort((a, b) => a.year.localeCompare(b.year));

// Pearson correlation helper
function pearson(x, y) {
    const n = Math.min(x.length, y.length);
    if (n < 2) return 0;
    let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0, sumY2 = 0;
    for (let i = 0; i < n; i++) {
        sumX += x[i]; sumY += y[i]; sumXY += x[i]*y[i];
        sumX2 += x[i]*x[i]; sumY2 += y[i]*y[i];
    }
    const num = n*sumXY - sumX*sumY;
    const den = Math.sqrt((n*sumX2 - sumX*sumX)*(n*sumY2 - sumY*sumY));
    return den === 0 ? 0 : (num/den).toFixed(4);
}

const corrRainGW = pearson(rainArr, gwArr);
const corrTempGW = pearson(tempArr, gwArr);
const corrRainRecharge = pearson(rainArr, rechargeArr);
const corrGWYield = pearson(gwArr.slice(0, borewellYieldArr.length), borewellYieldArr);
const corrDepthYield = pearson(borewellDepthArr, borewellYieldArr);
const corrExtractionGW = pearson(extractionArr, gwArr.slice(0, extractionArr.length));

// Districts needing immediate attention: high extraction + high stress + low GW
const criticalDistricts = districtStressPct.slice(0, 10);

// All district averages for extraction
const districtExtractionAvg = Object.entries(districtExtraction).map(([d, v]) => ({ district: d, avg: (v.sum / v.count).toFixed(1) }));
districtExtractionAvg.sort((a, b) => parseFloat(b.avg) - parseFloat(a.avg));

// Output result
const result = {
    overview: {
        totalRecords,
        totalColumns: 34,
        totalDistricts: districts.size,
        totalMandals: mandals.size,
        years: [...years].sort(),
        months: [...months],
        missingValues: { gw: missingGW, rain: missingRain, temp: missingTemp, yield: missingYield }
    },
    groundwater: {
        avgGW: avgGW.toFixed(2),
        minGW: gwMin.toFixed(2),
        maxGW: gwMax.toFixed(2),
        highestGWDistrict, highestGW: highestGW.toFixed(2),
        lowestGWDistrict, lowestGW: lowestGW.toFixed(2),
        maxDepthMandal, maxDepth: maxDepth.toFixed(2),
        minDepthMandal, minDepth: minDepth.toFixed(2),
        maxDepletionMandal, maxDepletionVal: maxDepletionVal.toFixed(3),
        worstDeclineYear, worstDeclineVal: worstDeclineVal.toFixed(3),
        districtGWAvg: districtGWAvg.slice(0, 33),
        monthGWAvg,
        yearGWAvg
    },
    rainfall: {
        avgRain: avgRain.toFixed(2),
        minRain: rainMin.toFixed(2),
        maxRain: rainMax.toFixed(2),
        highestRainDistrict, highestRain: highestRain.toFixed(2),
        districtRainAvg: districtRainAvg.slice(0, 33)
    },
    borewell: {
        avgYield: avgYield.toFixed(2),
        avgDepth: avgBorewellDepth.toFixed(2),
        highestYieldDistrict, highestYield: highestYield.toFixed(2),
        lowestYieldDistrict, lowestYield: lowestYield.toFixed(2),
        districtYieldAvg: districtYieldAvg.slice(0, 33),
        borewellSuccessCounts
    },
    stress: {
        stressCounts,
        riskLevelCounts,
        highestStressDistrict, highestStressPct: highestStressPct.toFixed(1),
        highestExtractionDistrict, highestExtractionRate: highestExtractionRate.toFixed(1),
        districtStressPct,
        districtExtractionAvg: districtExtractionAvg.slice(0, 33)
    },
    monthly: {
        maxGWMonth, maxGWMonthVal: maxGWMonthVal.toFixed(2),
        minGWMonth, minGWMonthVal: minGWMonthVal.toFixed(2)
    },
    correlations: {
        rainVsGW: corrRainGW,
        tempVsGW: corrTempGW,
        rainVsRecharge: corrRainRecharge,
        gwVsYield: corrGWYield,
        depthVsYield: corrDepthYield,
        extractionVsGW: corrExtractionGW
    },
    climate: {
        avgTemp: avgTemp.toFixed(2),
        avgRecharge: avgRecharge.toFixed(2),
        avgExtraction: avgExtraction.toFixed(2)
    }
};

console.log(JSON.stringify(result, null, 2));
