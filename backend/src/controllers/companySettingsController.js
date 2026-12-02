import prisma from "../config/database.js";

// ========================================
// GET COMPANY SETTINGS
// ========================================

export const getCompanySettings = async (req, res) => {
  try {
    let settings = await prisma.companySettings.findFirst();

    // Agar settings abhi exist nahi karti
    if (!settings) {
      settings = await prisma.companySettings.create({
        data: {},
      });
    }

    res.status(200).json(settings);
  } catch (error) {
    console.error(
      "Get company settings error:",
      error
    );

    res.status(500).json({
      message: "Failed to fetch company settings",
    });
  }
};

// ========================================
// UPDATE COMPANY SETTINGS
// ========================================

export const updateCompanySettings = async (
  req,
  res
) => {
  try {
    const {
      dashboardLogo,
      dashboardCompanyName,
      dashboardAddress,
      dashboardPhone,
      dashboardEmail,
      dashboardWebsite,

      estimateLogo,
      estimateCompanyName,
      estimateAddress,
      estimatePhone,
      estimateEmail,
      estimateWebsite,
      estimateGstin,
      estimateCin,
    } = req.body;

    // ------------------------------------
    // FIND EXISTING SETTINGS
    // ------------------------------------

    let settings =
      await prisma.companySettings.findFirst();

    // ------------------------------------
    // CREATE IF NOT EXISTS
    // ------------------------------------

    if (!settings) {
      settings =
        await prisma.companySettings.create({
          data: {
            dashboardLogo:
              dashboardLogo || null,

            dashboardCompanyName:
              dashboardCompanyName || null,

            dashboardAddress:
              dashboardAddress || null,

            dashboardPhone:
              dashboardPhone || null,

            dashboardEmail:
              dashboardEmail || null,

            dashboardWebsite:
              dashboardWebsite || null,

            estimateLogo:
              estimateLogo || null,

            estimateCompanyName:
              estimateCompanyName || null,

            estimateAddress:
              estimateAddress || null,

            estimatePhone:
              estimatePhone || null,

            estimateEmail:
              estimateEmail || null,

            estimateWebsite:
              estimateWebsite || null,

            estimateGstin:
              estimateGstin || null,

            estimateCin:
              estimateCin || null,
          },
        });
    }

    // ------------------------------------
    // UPDATE EXISTING SETTINGS
    // ------------------------------------

    else {
      settings =
        await prisma.companySettings.update({
          where: {
            id: settings.id,
          },

          data: {
            dashboardLogo:
              dashboardLogo ?? null,

            dashboardCompanyName:
              dashboardCompanyName ?? null,

            dashboardAddress:
              dashboardAddress ?? null,

            dashboardPhone:
              dashboardPhone ?? null,

            dashboardEmail:
              dashboardEmail ?? null,

            dashboardWebsite:
              dashboardWebsite ?? null,

            estimateLogo:
              estimateLogo ?? null,

            estimateCompanyName:
              estimateCompanyName ?? null,

            estimateAddress:
              estimateAddress ?? null,

            estimatePhone:
              estimatePhone ?? null,

            estimateEmail:
              estimateEmail ?? null,

            estimateWebsite:
              estimateWebsite ?? null,

            estimateGstin:
              estimateGstin ?? null,

            estimateCin:
              estimateCin ?? null,
          },
        });
    }

    res.status(200).json({
      message:
        "Company settings saved successfully",

      settings,
    });
  } catch (error) {
    console.error(
      "Update company settings error:",
      error
    );

    res.status(500).json({
      message:
        "Failed to save company settings",
    });
  }
};