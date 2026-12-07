/**
 * Aviso de privacidad vigente (Revisión 01, última actualización: 8 de octubre de 2026).
 * Al cambiar el texto, sube `privacyNoticeVersion`: todas las personas vuelven a aceptarlo.
 * Cada aceptación guarda la versión y el sha256 del texto aceptado.
 */
export const privacyNoticeVersion = "2026-10-08-rev01";

export const privacyNoticeTitle = "Aviso de privacidad";

export interface PrivacyNoticeSection {
  heading: string;
  paragraphs: string[];
}

export const privacyNoticeSections: PrivacyNoticeSection[] = [
  {
    heading: "Aviso de privacidad",
    paragraphs: [
      'En cumplimiento de lo dispuesto por la Ley Federal de Protección de Datos Personales en Posesión de los Particulares (la "Ley de Protección de Datos"), TFS Turbine Field Solutions, S.A. DE C.V., pone a su disposición el presente Aviso de Privacidad, respecto del tratamiento de sus datos personales:',
    ],
  },
  {
    heading: "1. Responsable del tratamiento de datos personales",
    paragraphs: [
      "TFS TURBINE FIELD SOLUTIONS, S.A. DE C.V., (en adelante TFS Turbine Field Solutions), con domicilio en Avenida Framboyanes, número 3303, Ciudad Industrial Bruno Pagliai, Veracruz, Veracruz de Ignacio de la Llave, Código Postal 91697, es responsable del tratamiento de sus datos personales y de su protección, en términos de lo dispuesto en la Ley de Protección de Datos.",
      "Para cualquier duda o consulta relacionada con el tratamiento de sus datos personales, podrá contactar al departamento Jurídico de TFS Turbine Field Solutions a través del correo electrónico aviso.privacidad@tfscorp.mx.",
    ],
  },
  {
    heading: "2. Finalidades del tratamiento de datos personales",
    paragraphs: [
      "TFS Turbine Field Solutions, en cumplimiento de lo dispuesto por la Ley de Protección de Datos, hace de su conocimiento que los datos personales que le sean proporcionados, serán tratados para las siguientes finalidades:",
      "I. Proporcionar los productos y/o servicios que haya solicitado o contratado, así como dar seguimiento a las solicitudes, cotizaciones y demás actividades relacionadas con la relación comercial.",
      "II. Analizar posibles negociaciones y, en su caso, celebrar contratos y demás actos jurídicos relacionados con la relación comercial.",
      "III. Evaluar la calidad de los productos y servicios que ofrece TFS Turbine Field Solutions.",
      "IV. Dar cumplimiento a los requerimientos realizados a TFS Turbine Field Solutions por autoridades competentes, así como a las obligaciones legales que resulten aplicables.",
      "V. Mantener actualizada la información y las bases de datos de TFS Turbine Field Solutions.",
      "VI. En el caso de colaboradores, integrar y mantener actualizados sus expedientes laborales, así como contar con la información de los contactos de emergencia que proporcionen, a fin de establecer comunicación en caso de emergencia.",
      "VII. Cumplir y hacer cumplir las obligaciones derivadas de las relaciones contractuales y comerciales que TFS Turbine Field Solutions mantenga con el Grupo Empresarial Nuvoil.",
      "VIII. Informar acerca de los productos y/o servicios ofrecidos por TFS Turbine Field Solutions, así como sobre promociones, novedades y demás información comercial.",
      "IX. Las demás finalidades que resulten aplicables y sean informadas al titular de conformidad con la Ley de Protección de Datos.",
    ],
  },
  {
    heading: "3. Datos personales que podrán recabarse",
    paragraphs: [
      "Para las finalidades mencionadas, TFS Turbine Field Solutions podrá recabar sus datos personales de distintas maneras, ya sea que sean proporcionados directamente por usted, de forma personal, vía telefónica o electrónica, o bien, a través de otras fuentes permitidas por la legislación aplicable en materia de protección de datos personales. Los datos personales que TFS Turbine Field Solutions podrá solicitar a efecto de llevar a cabo las finalidades anteriormente mencionadas, son los siguientes: nombre, nacionalidad, domicilio, estado civil, Registro Federal de Contribuyentes (en su caso), dirección de correo electrónico, número telefónico fijo, número celular, edad, nombres de familiares, teléfonos fijos y móviles de estos últimos, lugar de nacimiento, sexo, C.U.R.P., número de Cédula Profesional, ocupación, formación académica, y experiencia laboral.",
      "Tratándose de visitantes a las instalaciones de TFS Turbine Field Solutions, se recabarán únicamente el nombre, el tipo y número de la identificación presentada, la empresa u organización de procedencia, el motivo de la visita y la hora de entrada y salida, con la finalidad de controlar el acceso y mantener la seguridad de las instalaciones. La identificación se presenta únicamente para su verificación y no será retenida por TFS Turbine Field Solutions.",
      "TFS Turbine Field Solutions no recaba de manera ordinaria datos personales sensibles. No obstante, en caso de que resulte necesario recabar este tipo de datos, se obtendrá el consentimiento expreso y por escrito del titular para su tratamiento, a través de su firma autógrafa, firma electrónica, o cualquier mecanismo de autenticación, de conformidad con lo dispuesto por la Ley de Protección de Datos. Asimismo, TFS Turbine Field Solutions se compromete a: (i) tratar dichos datos bajo las medidas de seguridad, responsabilidad y confidencialidad aplicables; y, (ii) utilizarlos únicamente para las finalidades que justifiquen su tratamiento y de conformidad con lo dispuesto por la Ley de Protección de Datos.",
    ],
  },
  {
    heading: "4. Medidas de seguridad",
    paragraphs: [
      "TFS Turbine Field Solutions, como responsable del tratamiento de sus datos personales, implementa medidas de seguridad administrativas, técnicas y físicas para proteger los datos personales que se encuentren bajo su responsabilidad y prevenir su daño, pérdida, alteración, destrucción o acceso, uso, o tratamiento no autorizado, de conformidad con las disposiciones legales aplicables y las políticas internas de la empresa.",
    ],
  },
  {
    heading: "5. Ejercicio de los derechos de acceso, rectificación, cancelación y oposición (derechos ARCO)",
    paragraphs: [
      "Usted podrá ejercer en cualquier momento sus derechos de acceso, rectificación, cancelación y oposición (derechos ARCO), así como revocar el consentimiento que, en su caso, nos haya otorgado para el tratamiento de sus datos personales, salvo en los casos de excepción previstos en la legislación aplicable.",
      "Para conocer el procedimiento, requisitos y plazos para el ejercicio de sus derechos ARCO y/o la revocación de su consentimiento, podrá presentar su solicitud a través del correo electrónico aviso.privacidad@tfscorp.mx, indicando el derecho que desea ejercer y proporcionando la información necesaria para la atención. La solicitud será atendida de conformidad con los plazos y términos establecidos en la Ley de Protección de Datos y demás disposiciones aplicables. La determinación correspondiente será comunicada al titular a través del correo electrónico proporcionado para tal efecto.",
    ],
  },
  {
    heading: "6. Limitación del uso o divulgación de sus datos personales",
    paragraphs: [
      "Usted podrá solicitar en cualquier momento la limitación del uso o divulgación de sus datos personales, mediante una solicitud enviada al correo electrónico aviso.privacidad@tfscorp.mx., indicando la limitación que desea realizar. TFS Turbine Field Solutions dará trámite a su solicitud, y en su caso, aplicará la limitación correspondiente, informándole sobre la misma por el mismo medio.",
    ],
  },
  {
    heading: "7. Transferencia de datos",
    paragraphs: [
      "Sus datos personales podrán ser transferidos y tratados dentro y fuera del país, por TFS Turbine Field Solutions, así como por las empresas que integran el Grupo Empresarial Nuvoil. Asimismo, sus datos personales podrán ser transferidos a autoridades competentes cuando sean requeridos en ejercicio de sus atribuciones, así como en los demás supuestos permitidos o previstos por la legislación aplicable.",
      "Los terceros que, en su caso reciban sus datos personales, estarán obligados a tratarlos de conformidad con las disposiciones aplicables en materia de protección de datos personales y únicamente para las finalidades que correspondan.",
      "Cuando sea necesario obtener su consentimiento para realizar alguna transferencia de sus datos personales, TFS Turbine Field Solutions lo solicitará en los términos establecidos por la legislación aplicable.",
    ],
  },
  {
    heading: "8. Uso de cookies",
    paragraphs: [
      'Esta página web utiliza "cookies", que son archivos de texto que se almacenan en su dispositivo cuando visita nuestro sitio web y que permiten obtener información relacionada con su navegación, así como facilitar y mejorar su experiencia de usuario. Usted puede aceptar, rechazar, bloquear o eliminar las cookies mediante la configuración de su navegador web. Sin embargo, tenga en cuenta que la desactivación de determinadas cookies puede afectar el funcionamiento o la disponibilidad de algunas funcionalidades de nuestro sitio web.',
    ],
  },
  {
    heading: "9. Consentimiento",
    paragraphs: [
      "Cuando el tratamiento de sus datos personales requiera de su consentimiento, TFS Turbine Field Solutions lo solicitará en los términos establecidos por la legislación aplicable. En los casos en que la legislación permita obtener el consentimiento de manera tácita, este se entenderá otorgado cuando el titular no manifieste su negativa al tratamiento de sus datos personales mediante el correo electrónico aviso.privacidad@tfscorp.mx.",
    ],
  },
  {
    heading: "10. Modificaciones al aviso de privacidad",
    paragraphs: [
      "TFS Turbine Field Solutions podrá modificar o actualizar el presente Aviso de Privacidad, con el propósito de adecuarlo, mejorarlo y/o actualizarlo de acuerdo con nuevas disposiciones legislativas, políticas internas o nuevos requerimientos de la empresa. Cualquier modificación será comunicada mediante su publicación en el sitio web www.tfscorp.com.mx.",
      "TFS TURBINE FIELD SOLUTIONS, S.A. DE C.V.",
      "Fecha de última actualización: 08 de octubre de 2026",
    ],
  },
];

/**
 * Traducción de cortesía al inglés, solo para mostrarla. La versión en español es la jurídicamente vinculante: es la
 * que se acepta y la que entra en el sha256 de cada aceptación. Al cambiar el texto en español, actualiza también este.
 */
export const privacyNoticeSectionsEn: PrivacyNoticeSection[] = [
  {
    heading: "Privacy notice",
    paragraphs: [
      'In compliance with the provisions of the Federal Law on the Protection of Personal Data Held by Private Parties (the "Data Protection Law"), TFS Turbine Field Solutions, S.A. DE C.V. makes this Privacy Notice available to you regarding the processing of your personal data:',
    ],
  },
  {
    heading: "1. Party responsible for processing personal data",
    paragraphs: [
      "TFS TURBINE FIELD SOLUTIONS, S.A. DE C.V. (hereinafter TFS Turbine Field Solutions), with its address at Avenida Framboyanes, number 3303, Ciudad Industrial Bruno Pagliai, Veracruz, Veracruz de Ignacio de la Llave, Postal Code 91697, is responsible for the processing of your personal data and for its protection, under the terms of the Data Protection Law.",
      "For any question or inquiry related to the processing of your personal data, you may contact the Legal department of TFS Turbine Field Solutions by email at aviso.privacidad@tfscorp.mx.",
    ],
  },
  {
    heading: "2. Purposes of the processing of personal data",
    paragraphs: [
      "TFS Turbine Field Solutions, in compliance with the provisions of the Data Protection Law, informs you that the personal data provided to it will be processed for the following purposes:",
      "I. To provide the products and/or services you have requested or contracted, and to follow up on requests, quotations and other activities related to the business relationship.",
      "II. To analyze possible negotiations and, where applicable, enter into contracts and other legal acts related to the business relationship.",
      "III. To evaluate the quality of the products and services offered by TFS Turbine Field Solutions.",
      "IV. To comply with requests made to TFS Turbine Field Solutions by competent authorities, as well as with any applicable legal obligations.",
      "V. To keep the information and databases of TFS Turbine Field Solutions up to date.",
      "VI. In the case of employees, to compile and keep their employment files up to date, and to have the information of the emergency contacts they provide, in order to establish communication in the event of an emergency.",
      "VII. To fulfill and enforce the obligations arising from the contractual and business relationships that TFS Turbine Field Solutions maintains with Grupo Empresarial Nuvoil.",
      "VIII. To provide information about the products and/or services offered by TFS Turbine Field Solutions, as well as about promotions, news and other commercial information.",
      "IX. Any other purposes that may apply and are disclosed to the data subject in accordance with the Data Protection Law.",
    ],
  },
  {
    heading: "3. Personal data that may be collected",
    paragraphs: [
      "For the purposes mentioned, TFS Turbine Field Solutions may collect your personal data in different ways, whether provided directly by you, in person, by telephone or electronically, or through other sources permitted by the applicable personal data protection legislation. The personal data that TFS Turbine Field Solutions may request in order to carry out the purposes mentioned above are the following: name, nationality, address, marital status, Federal Taxpayer Registry (RFC) number (where applicable), email address, landline number, cellphone number, age, names of relatives and their landline and mobile numbers, place of birth, sex, C.U.R.P., professional license number, occupation, academic background and work experience.",
      "In the case of visitors to the facilities of TFS Turbine Field Solutions, only the name, the type and number of the identification presented, the company or organization they come from, the reason for the visit and the time of entry and exit will be collected, in order to control access and maintain the security of the facilities. The identification is presented only for verification and will not be retained by TFS Turbine Field Solutions.",
      "TFS Turbine Field Solutions does not ordinarily collect sensitive personal data. However, should it be necessary to collect this type of data, the express written consent of the data subject will be obtained for its processing, through their handwritten signature, electronic signature or any authentication mechanism, in accordance with the provisions of the Data Protection Law. Likewise, TFS Turbine Field Solutions undertakes to: (i) process such data under the applicable security, accountability and confidentiality measures; and (ii) use it only for the purposes that justify its processing and in accordance with the provisions of the Data Protection Law.",
    ],
  },
  {
    heading: "4. Security measures",
    paragraphs: [
      "TFS Turbine Field Solutions, as the party responsible for processing your personal data, implements administrative, technical and physical security measures to protect the personal data under its responsibility and to prevent its damage, loss, alteration, destruction or unauthorized access, use or processing, in accordance with the applicable legal provisions and the company’s internal policies.",
    ],
  },
  {
    heading: "5. Exercise of the rights of access, rectification, cancellation and objection (ARCO rights)",
    paragraphs: [
      "You may at any time exercise your rights of access, rectification, cancellation and objection (ARCO rights), as well as revoke any consent you may have given us for the processing of your personal data, except in the cases of exception provided for in the applicable legislation.",
      "To learn about the procedure, requirements and deadlines for exercising your ARCO rights and/or revoking your consent, you may submit your request by email to aviso.privacidad@tfscorp.mx, stating the right you wish to exercise and providing the information necessary to handle it. The request will be handled in accordance with the deadlines and terms established in the Data Protection Law and other applicable provisions. The corresponding decision will be communicated to the data subject through the email address provided for that purpose.",
    ],
  },
  {
    heading: "6. Limitation of the use or disclosure of your personal data",
    paragraphs: [
      "You may at any time request the limitation of the use or disclosure of your personal data by sending a request to the email address aviso.privacidad@tfscorp.mx, stating the limitation you wish to make. TFS Turbine Field Solutions will process your request and, where applicable, will apply the corresponding limitation, informing you of it by the same means.",
    ],
  },
  {
    heading: "7. Data transfers",
    paragraphs: [
      "Your personal data may be transferred and processed inside and outside the country by TFS Turbine Field Solutions, as well as by the companies that make up Grupo Empresarial Nuvoil. Likewise, your personal data may be transferred to competent authorities when required in the exercise of their powers, as well as in the other cases permitted or provided for by the applicable legislation.",
      "Any third parties that receive your personal data will be obliged to process it in accordance with the applicable personal data protection provisions and only for the corresponding purposes.",
      "When it is necessary to obtain your consent to make a transfer of your personal data, TFS Turbine Field Solutions will request it under the terms established by the applicable legislation.",
    ],
  },
  {
    heading: "8. Use of cookies",
    paragraphs: [
      'This website uses "cookies", which are text files stored on your device when you visit our website and which make it possible to obtain information related to your browsing, as well as to facilitate and improve your user experience. You can accept, reject, block or delete cookies through your web browser settings. However, please note that disabling certain cookies may affect the operation or availability of some features of our website.',
    ],
  },
  {
    heading: "9. Consent",
    paragraphs: [
      "When the processing of your personal data requires your consent, TFS Turbine Field Solutions will request it under the terms established by the applicable legislation. In cases where the legislation allows consent to be obtained tacitly, it will be deemed granted when the data subject does not express their objection to the processing of their personal data by email to aviso.privacidad@tfscorp.mx.",
    ],
  },
  {
    heading: "10. Changes to the privacy notice",
    paragraphs: [
      "TFS Turbine Field Solutions may modify or update this Privacy Notice in order to adapt, improve and/or update it in accordance with new legislative provisions, internal policies or new company requirements. Any modification will be communicated through its publication on the website www.tfscorp.com.mx.",
      "TFS TURBINE FIELD SOLUTIONS, S.A. DE C.V.",
      "Date of last update: October 8, 2026",
    ],
  },
];
