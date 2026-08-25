import { PrismaClient, RejectionReasonSection } from '@prisma/client';

const prisma = new PrismaClient();

const reasons = [
    // Store
    { section: RejectionReasonSection.STORE, fieldName: 'storeName', code: 'INAPPROPRIATE_NAME', label: 'Store name contains restricted or offensive words' },
    { section: RejectionReasonSection.STORE, fieldName: 'storeName', code: 'TRADEMARK_VIOLATION', label: 'Store name similar to an existing trademark or brand' },
    { section: RejectionReasonSection.STORE, fieldName: 'storeName', code: 'MISLEADING_NAME', label: 'Store name includes contact info or web links' },
    { section: RejectionReasonSection.STORE, fieldName: 'storeName', code: 'MISLEADING_NAME', label: 'Store name has misleading or prohibited words' },
    { section: RejectionReasonSection.STORE, fieldName: 'storeName', code: 'SPECIAL_CHARS', label: 'Store name has unsupported special characters' },

    // Business details
    // Business Verification
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'businessRegistrationCert', code: 'INCOMPLETE_DOCUMENT', label: 'Business registration certificate is incomplete or missing pages' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'businessRegistrationCert', code: 'BLURRY_IMAGE', label: 'Business registration certificate is unclear or unreadable, please reupload' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'businessRegistrationCert', code: 'EXPIRED_DOCUMENT', label: 'Business registration certificate is expired' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'businessRegistrationCert', code: 'WRONG_DOCUMENT', label: 'Unsupported or wrong document uploaded' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'businessRegistrationCert', code: 'TAMPERED_DOCUMENT', label: 'Business registration certificate appears edited, tampered, or altered' },

    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'legalForm', code: 'INVALID_BUSINESS_TYPE', label: 'Business type is not eligible for registration' },

    // Full Name - NIC
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerFullName', code: 'MISMATCH_WITH_ID', label: 'Full name does not match uploaded national identity card' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerFullName', code: 'INVALID_FORMAT', label: 'Name contains unsupported characters' },

    // Full Name - Passport
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerFullName', code: 'MISMATCH_WITH_ID', label: 'Full name does not match uploaded passport' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerFullName', code: 'INVALID_FORMAT', label: 'Name contains unsupported characters' },

    // NIC Number
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerNicNumber', code: 'MISMATCH_WITH_DOCUMENT', label: 'National identity card number does not match uploaded document' },

    // Passport Number
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerPassportNumber', code: 'MISMATCH_WITH_DOCUMENT', label: 'Passport number does not match uploaded document' },

    // Legal Name
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'legalName', code: 'MISMATCH_WITH_CERT', label: 'Legal name does not match uploaded business registration certificate' },

    // Legal Form
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'legalForm', code: 'MISMATCH_WITH_CERT', label: 'Legal form does not match uploaded business registration certificate' },

    // Business Registration Number
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'businessRegistrationNumber', code: 'MISMATCH_WITH_CERT', label: 'Business registration number does not match uploaded business registration certificate' },

    // NIC Document
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'nicFront', code: 'BLURRY_IMAGE', label: 'National identity card is unclear or unreadable, please reupload' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'nicFront', code: 'WRONG_DOCUMENT', label: 'Unsupported or wrong document uploaded' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'nicFront', code: 'EXPIRED_DOCUMENT', label: 'National identity card is expired' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'nicFront', code: 'TAMPERED_DOCUMENT', label: 'National identity card appears edited, tampered, or altered' },

    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'nicBack', code: 'BLURRY_IMAGE', label: 'National identity card is unclear or unreadable, please reupload' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'nicBack', code: 'WRONG_DOCUMENT', label: 'Unsupported or wrong document uploaded' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'nicBack', code: 'EXPIRED_DOCUMENT', label: 'National identity card is expired' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'nicBack', code: 'TAMPERED_DOCUMENT', label: 'National identity card appears edited, tampered, or altered' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'nicBack', code: 'SAME_SIDE_UPLOADED', label: 'Same side of NIC uploaded for both sides' },

    // Seller NIC Document
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerNicFront', code: 'BLURRY_IMAGE', label: 'National identity card is unclear or unreadable, please reupload' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerNicFront', code: 'WRONG_DOCUMENT', label: 'Unsupported or wrong document uploaded' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerNicFront', code: 'EXPIRED_DOCUMENT', label: 'National identity card is expired' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerNicFront', code: 'TAMPERED_DOCUMENT', label: 'National identity card appears edited, tampered, or altered' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerNicFront', code: 'INFO_NOT_VISIBLE', label: 'Information on the card is not clearly visible' },

    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerNicBack', code: 'BLURRY_IMAGE', label: 'National identity card is unclear or unreadable, please reupload' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerNicBack', code: 'WRONG_DOCUMENT', label: 'Unsupported or wrong document uploaded' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerNicBack', code: 'EXPIRED_DOCUMENT', label: 'National identity card is expired' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerNicBack', code: 'TAMPERED_DOCUMENT', label: 'National identity card appears edited, tampered, or altered' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerNicBack', code: 'SAME_SIDE_UPLOADED', label: 'Same side of NIC uploaded for both sides' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerNicBack', code: 'INFO_NOT_VISIBLE', label: 'Information on the card is not clearly visible' },

    // Passport Document
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'passport', code: 'BLURRY_IMAGE', label: 'Passport is unclear or unreadable, please reupload' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'passport', code: 'WRONG_DOCUMENT', label: 'Unsupported or wrong document uploaded' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'passport', code: 'EXPIRED_DOCUMENT', label: 'Passport is expired' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'passport', code: 'TAMPERED_DOCUMENT', label: 'Passport appears edited, tampered, or altered' },

    // Seller Passport Document
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerPassport', code: 'BLURRY_IMAGE', label: 'Passport is unclear or unreadable, please reupload' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerPassport', code: 'WRONG_DOCUMENT', label: 'Unsupported or wrong document uploaded' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerPassport', code: 'EXPIRED_DOCUMENT', label: 'Passport is expired' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerPassport', code: 'TAMPERED_DOCUMENT', label: 'Passport appears edited, tampered, or altered' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'sellerPassport', code: 'INFO_NOT_VISIBLE', label: 'Information on the passport is not clearly visible' },

    // PIC Full Name - assuming similar to sellerFullName, but for PIC
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'picFullName', code: 'MISMATCH_WITH_ID', label: 'Full name does not match uploaded national identity card' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'picFullName', code: 'INVALID_FORMAT', label: 'Name contains unsupported characters' },

    // PIC NIC Number
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'picNicNumber', code: 'MISMATCH_WITH_DOCUMENT', label: 'National identity card number does not match uploaded document' },

    // PIC Passport Number
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'picPassportNumber', code: 'MISMATCH_WITH_DOCUMENT', label: 'Passport number does not match uploaded document' },

    // PIC NIC Document
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'picNicFront', code: 'BLURRY_IMAGE', label: 'National identity card is unclear or unreadable, please reupload' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'picNicFront', code: 'WRONG_DOCUMENT', label: 'Unsupported or wrong document uploaded' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'picNicFront', code: 'EXPIRED_DOCUMENT', label: 'National identity card is expired' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'picNicFront', code: 'TAMPERED_DOCUMENT', label: 'National identity card appears edited, tampered, or altered' },

    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'picNicBack', code: 'BLURRY_IMAGE', label: 'National identity card is unclear or unreadable, please reupload' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'picNicBack', code: 'WRONG_DOCUMENT', label: 'Unsupported or wrong document uploaded' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'picNicBack', code: 'EXPIRED_DOCUMENT', label: 'National identity card is expired' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'picNicBack', code: 'TAMPERED_DOCUMENT', label: 'National identity card appears edited, tampered, or altered' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'picNicBack', code: 'SAME_SIDE_UPLOADED', label: 'Same side of NIC uploaded for both sides' },

    // PIC Passport Document
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'picPassport', code: 'BLURRY_IMAGE', label: 'Passport is unclear or unreadable, please reupload' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'picPassport', code: 'WRONG_DOCUMENT', label: 'Unsupported or wrong document uploaded' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'picPassport', code: 'EXPIRED_DOCUMENT', label: 'Passport is expired' },
    { section: RejectionReasonSection.BUSINESS_DETAILS, fieldName: 'picPassport', code: 'TAMPERED_DOCUMENT', label: 'Passport appears edited, tampered, or altered' },

    // Bank details
    // Bank Statement
    { section: RejectionReasonSection.BANK_DETAILS, fieldName: 'bankStatement', code: 'INCOMPLETE_DOCUMENT', label: 'Bank statement is incomplete or missing pages' },
    { section: RejectionReasonSection.BANK_DETAILS, fieldName: 'bankStatement', code: 'BLURRY_IMAGE', label: 'Bank statement is unclear or unreadable, please reupload' },
    { section: RejectionReasonSection.BANK_DETAILS, fieldName: 'bankStatement', code: 'WRONG_DOCUMENT', label: 'Unsupported or wrong document uploaded' },
    { section: RejectionReasonSection.BANK_DETAILS, fieldName: 'bankStatement', code: 'OUTDATED_STATEMENT', label: 'Bank statement is outdated, please upload a recent one' },
    { section: RejectionReasonSection.BANK_DETAILS, fieldName: 'bankStatement', code: 'TAMPERED_DOCUMENT', label: 'Document appears edited, tampered, or altered' },

    // Account Name
    { section: RejectionReasonSection.BANK_DETAILS, fieldName: 'accountHolderName', code: 'MISMATCH_WITH_STATEMENT', label: 'Account holder name does not match uploaded bank statement' },
    { section: RejectionReasonSection.BANK_DETAILS, fieldName: 'accountHolderName', code: 'MISMATCH_WITH_ID', label: 'Account holder name does not match with a legal name' },

    // Account Number
    { section: RejectionReasonSection.BANK_DETAILS, fieldName: 'accountNumber', code: 'MISMATCH_WITH_STATEMENT', label: 'Account number does not match uploaded bank statement' },

    // Bank Name
    { section: RejectionReasonSection.BANK_DETAILS, fieldName: 'bankName', code: 'MISMATCH_WITH_STATEMENT', label: 'Bank name does not match uploaded bank statement' },

    // Branch Name
    { section: RejectionReasonSection.BANK_DETAILS, fieldName: 'branchName', code: 'MISMATCH_WITH_STATEMENT', label: 'Branch name does not match uploaded bank statement' },

    // Address Details
    { section: RejectionReasonSection.ADDRESS_DETAILS, fieldName: 'addressDetails', code: 'COORDINATES_MISMATCH', label: 'Select city on the map that matches the map location' },
];

async function main() {
    try {
        for (const r of reasons) {
            const existing = await prisma.rejectionReason.findFirst({
                where: { section: r.section, fieldName: r.fieldName, code: r.code },
            });
            if (existing) {
                if (!existing.isActive || existing.label !== r.label) {
                    await prisma.rejectionReason.update({ where: { id: existing.id }, data: { label: r.label, isActive: true } });
                    console.log(`Updated reason: ${r.section}.${r.fieldName}.${r.code}`);
                } else {
                    console.log(`Exists: ${r.section}.${r.fieldName}.${r.code}`);
                }
                continue;
            }

            await prisma.rejectionReason.create({ data: { id: undefined as any, section: r.section, fieldName: r.fieldName, code: r.code, label: r.label, isActive: true } });
            console.log(`Created reason: ${r.section}.${r.fieldName}.${r.code}`);
        }
    } catch (err) {
        console.error('Seeding failed:', err);
        throw err;
    } finally {
        await prisma.$disconnect();
    }
}

main();
